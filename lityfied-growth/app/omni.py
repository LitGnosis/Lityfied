"""Atomic multi-deliverable orchestration. No external calls in request handlers."""
from uuid import UUID,uuid4
from fastapi import APIRouter,Depends,HTTPException,Request
from fastapi.responses import HTMLResponse
from pathlib import Path
from psycopg.types.json import Jsonb
from app.core import db,env,flag,rate
from app.clip import session,require_origin
from app import billing
from app.projects import own
from app.project_contract import context_snapshot
from app.unified import ready,enabled
from app.omni_contract import RunBrief,recipe_plan,quote_plan
from app.queue_signal import wake

router=APIRouter(prefix='/v1/omni')
@router.post('/quote')
def quote(body:RunBrief,request:Request):
    require_origin(request)
    q=quote_plan(body)
    q['within_budget']=q['credits']<=body.max_credits
    q['enabled']=flag('OMNI_ENABLED') and enabled()
    try:
        for t in recipe_plan(body):ready(t['payload'])
    except HTTPException:q['enabled']=False
    return q

@router.post('/runs',status_code=202)
def start(body:RunBrief,request:Request,w=Depends(session)):
    require_origin(request)
    if not flag('OMNI_ENABLED'):raise HTTPException(503,'Omni production is not enabled')
    tasks=recipe_plan(body);n=sum(t['credits'] for t in tasks)
    if n>body.max_credits or n>10:raise HTTPException(409,'Production exceeds approved credit budget')
    for t in tasks:ready(t['payload'])
    wid=w['id'];spec=body.model_dump(mode='json',exclude={'request_id','max_credits'})
    with db() as c:
        member=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone()
        if not billing.active(member):raise HTTPException(402,'An active membership is required')
        old=c.execute('SELECT id,specification,credits FROM omni_runs WHERE workspace_id=%s AND request_id=%s',(wid,body.request_id)).fetchone()
        if old:
            if old['specification']!=spec:raise HTTPException(409,'Request ID reused')
            return {'id':old['id'],'credits':old['credits'],'duplicate':True}
        c.execute('SELECT pg_advisory_xact_lock(761725346)')
        if not rate(c,'unified:'+str(wid),5,86400):raise HTTPException(429,'Daily workflow limit')
        total=c.execute("SELECT coalesce(sum(credits),0) AS n FROM unified_jobs WHERE created_at>=now()-interval '24 hours'").fetchone()['n']
        if total+n>int(env('UNIFIED_DAILY_GLOBAL_CREDITS','30')):raise HTTPException(429,'Daily production cap reached')
        if c.execute("SELECT 1 FROM unified_jobs WHERE workspace_id=%s AND state IN ('queued','running','uncertain') LIMIT 1",(wid,)).fetchone():raise HTTPException(409,'Another production is running or requires review')
        p=own(c,body.project_id,wid,True)
        if p['revision']!=body.project_revision:raise HTTPException(409,'Project changed; reload and quote again')
        recent=c.execute("SELECT kind,result FROM unified_jobs WHERE workspace_id=%s AND project_id=%s AND state='complete' AND kind IN ('chat','script','research') ORDER BY created_at DESC LIMIT 4",(wid,body.project_id)).fetchall()
        ctx=context_snapshot(p,recent)
        rid=uuid4()
        c.execute('INSERT INTO omni_runs(id,workspace_id,project_id,request_id,specification,credits) VALUES(%s,%s,%s,%s,%s,%s)',(rid,wid,body.project_id,body.request_id,Jsonb(spec),n))
        ids=[];source=None
        for t in tasks:
            jid=uuid4();payload=dict(t['payload'])
            if t['kind']=='video' and source:payload['source_job_id']=str(source)
            if t['kind']=='photo':source=jid
            dep=ids[-1] if ids else None
            billing.debit(c,wid,'unified:'+str(jid),t['credits'],cinema=True)
            c.execute('INSERT INTO unified_jobs(id,workspace_id,request_id,kind,payload,credits,project_id,project_context,omni_run_id,depends_on) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)',(jid,wid,uuid4(),t['kind'],Jsonb(payload),t['credits'],body.project_id,Jsonb(ctx),rid,dep))
            ids.append(jid)
    wake('media')
    return {'id':rid,'credits':n,'jobs':ids}

@router.get('/runs')
def runs(w=Depends(session)):
    with db() as c:
        rows=c.execute('SELECT id,specification,credits,created_at FROM omni_runs WHERE workspace_id=%s ORDER BY created_at DESC LIMIT 20',(w['id'],)).fetchall()
        for r in rows:
            r['jobs']=c.execute("SELECT id,kind,state,stage,credits,payload->>'title' AS title,error FROM unified_jobs WHERE workspace_id=%s AND omni_run_id=%s ORDER BY created_at,id",(w['id'],r['id'])).fetchall()
            r['title']=r.pop('specification')['title']
        return rows

@router.post('/runs/{rid}/cancel-unstarted')
def cancel_unstarted(rid:UUID,request:Request,w=Depends(session)):
    require_origin(request)
    wid=w['id']
    with db() as c:
        c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(wid,))
        if not c.execute('SELECT 1 FROM omni_runs WHERE id=%s AND workspace_id=%s',(rid,wid)).fetchone():raise HTTPException(404,'Production not found')
        # Never refund a task that has begun. Row locks serialize with worker claims.
        rows=c.execute("SELECT id,credits FROM unified_jobs WHERE workspace_id=%s AND omni_run_id=%s AND state='queued' AND stage='plan' AND checkpoint='{}'::jsonb AND started_at IS NULL FOR UPDATE",(wid,rid)).fetchall()
        for r in rows:
            c.execute("UPDATE unified_jobs SET state='failed',error='Cancelled before any provider call',completed_at=now() WHERE id=%s",(r['id'],))
            billing.reverse_debit(c,wid,'unified:'+str(r['id']),cinema=True)
        return {'cancelled':len(rows),'returned_credits':sum(r['credits'] for r in rows),'note':'Started and uncertain jobs were not changed.'}
