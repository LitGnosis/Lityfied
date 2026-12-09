"""Owner-only operations dashboard and idempotent failed-job credit restoration."""
from pathlib import Path
from typing import Literal
from uuid import UUID
from fastapi import APIRouter,Depends,HTTPException,Request,Response
from fastapi.responses import HTMLResponse
from pydantic import BaseModel,ConfigDict,Field
from app.core import db,env
from app.clip import session,require_origin
from app import billing,core_launch
from app.runpod_budget import limits,BudgetUnavailable
router=APIRouter()
def admin(w=Depends(session)):
    email=env('LITYFIED_ADMIN_EMAIL').strip().casefold()
    if not email or not w or str(w.get('owner_email','')).casefold()!=email:raise HTTPException(403,'Administrator access required')
    with db() as c:
        a=c.execute('SELECT 1 FROM clip_accounts WHERE workspace_id=%s AND lower(email)=%s',(w['id'],email)).fetchone()
    if not a:raise HTTPException(403,'Administrator access required')
    return w
def private(response):response.headers['Cache-Control']='private, no-store'
@router.get('/admin',response_class=HTMLResponse)
def page(w=Depends(admin)):
    return HTMLResponse(Path('web/launch-admin.html').read_text(),headers={'Cache-Control':'private, no-store'})
@router.get('/core',response_class=HTMLResponse)
def core_page():return HTMLResponse(Path('web/core-studio.html').read_text(),headers={'Cache-Control':'no-store'})
@router.get('/v1/unified/core/config')
def public_catalog(response:Response):
    private(response)
    return {'tools':core_launch.catalog(),'checkout_open':core_launch.checkout_ready()}
@router.get('/v1/unified/core/account')
def account(response:Response,w=Depends(session)):
    private(response)
    with db() as c:n=billing.balance(c,w['id'],True)
    return {'tools':core_launch.catalog(w),'credits':n,'email':w['owner_email']}
def estimate(j,costs):
    if not costs:return None
    k=j['kind']
    if j['source']=='advanced':return costs.get(k)
    if k=='photo':return costs.get('image')
    if k=='photo_edit':return costs.get('image_edit')
    if k=='voice':return costs.get('speech')
    if k=='video':
        try:n=max(1,min(6,int(j['seconds'])//5))
        except (ValueError,TypeError):return None
        return n*(costs['image']+costs['video'])+(costs['speech'] if j['narration']=='true' else 0)
    return None
@router.get('/v1/launch-admin/summary')
def summary(response:Response,w=Depends(admin)):
    private(response)
    with db() as c:
        counts=c.execute("""SELECT count(*) AS registered,
          count(*) FILTER(WHERE EXISTS(SELECT 1 FROM clip_sessions s WHERE s.workspace_id=a.workspace_id AND s.expires_at>now())) AS active,
          COALESCE(sum((SELECT COALESCE(sum(delta),0) FROM cinema_credit_ledger l WHERE l.workspace_id=a.workspace_id)),0) AS total_credits
          FROM clip_accounts a""").fetchone()
        users=c.execute("""SELECT a.workspace_id,a.email,a.created_at,
          COALESCE((SELECT sum(delta) FROM cinema_credit_ledger l WHERE l.workspace_id=a.workspace_id),0) AS credits,
          EXISTS(SELECT 1 FROM clip_sessions s WHERE s.workspace_id=a.workspace_id AND s.expires_at>now()) AS active
          FROM clip_accounts a ORDER BY a.created_at DESC LIMIT 200""").fetchall()
        jobs=c.execute("""WITH recent AS (
          SELECT 'unified'::text AS source,id,workspace_id,kind,state,created_at,payload FROM unified_jobs
          UNION ALL SELECT 'advanced'::text,id,workspace_id,kind,state,created_at,payload FROM advanced_media_jobs
          ), limited AS (SELECT * FROM recent ORDER BY created_at DESC LIMIT 100)
          SELECT j.source,j.id,j.workspace_id,j.kind,j.state,j.created_at,w.owner_email,
          j.payload->>'seconds' AS seconds,j.payload->>'narration' AS narration,
          COALESCE(-d.delta,0) AS debited,COALESCE(r.delta,0) AS restored
          FROM limited j JOIN workspaces w ON w.id=j.workspace_id
          LEFT JOIN cinema_credit_ledger d ON d.workspace_id=j.workspace_id AND d.reference=j.source||':'||j.id::text AND d.delta<0
          LEFT JOIN cinema_credit_ledger r ON r.workspace_id=j.workspace_id AND r.reference='reversal:'||j.source||':'||j.id::text
          ORDER BY j.created_at DESC""").fetchall()
        reserved=c.execute("""SELECT COALESCE(sum(reserved_cents) FILTER(WHERE created_at >= date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'),0) AS today,
          COALESCE(sum(reserved_cents) FILTER(WHERE created_at >= date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'),0) AS month FROM runpod_budget_reservations""").fetchone()
    try:daily,monthly,costs=limits()
    except BudgetUnavailable:daily=monthly=None;costs={}
    for j in jobs:
        j['refundable']=j['state']=='failed' and j['debited']>0 and j['restored']==0 and (j['source']=='advanced' or j['kind'] in ('photo','video','voice'))
        j['estimated_gpu_cents']=estimate(j,costs)
    return {'users':users,'counts':counts,'jobs':jobs,'reserved_cents':reserved,'caps_cents':{'daily':daily,'monthly':monthly},'note':'Active = at least one unexpired session. GPU estimates use current reservation rates, not actual invoices. Lists limited to 200 users and 100 jobs.'}
class Refund(BaseModel):
    model_config=ConfigDict(extra='forbid')
    source:Literal['unified','advanced']
    job_id:UUID
    reason:str=Field(min_length=3,max_length=500)
@router.post('/v1/launch-admin/refund')
def refund(body:Refund,request:Request,response:Response,w=Depends(admin)):
    require_origin(request);private(response)
    reason=body.reason.strip()
    if len(reason)<3:raise HTTPException(422,'Refund reason required')
    table={'unified':'unified_jobs','advanced':'advanced_media_jobs'}[body.source]
    reference=body.source+':'+str(body.job_id)
    with db() as c:
        initial=c.execute(f'SELECT workspace_id FROM {table} WHERE id=%s',(body.job_id,)).fetchone()
        if not initial:raise HTTPException(404,'Job not found')
        wid=initial['workspace_id']
        c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(wid,))
        job=c.execute(f'SELECT state,kind FROM {table} WHERE id=%s AND workspace_id=%s FOR UPDATE',(body.job_id,wid)).fetchone()
        if not job or job['state']!='failed':raise HTTPException(409,'Only confirmed failed jobs can be refunded')
        if body.source=='unified' and job['kind'] not in ('photo','video','voice'):raise HTTPException(409,'Only core jobs are eligible')
        debit=c.execute('SELECT delta FROM cinema_credit_ledger WHERE workspace_id=%s AND reference=%s AND delta<0',(wid,reference)).fetchone()
        if not debit:raise HTTPException(409,'No recorded credit debit for this job')
        amount=-debit['delta']
        existing=c.execute('SELECT delta FROM cinema_credit_ledger WHERE workspace_id=%s AND reference=%s',(wid,'reversal:'+reference)).fetchone()
        if existing:
            if existing['delta']!=amount:raise HTTPException(409,'Existing reversal requires review')
            return {'status':'already_refunded','credits':amount}
        billing.reverse_debit(c,wid,reference,cinema=True)
        c.execute('INSERT INTO launch_admin_refunds(source,job_id,workspace_id,admin_workspace_id,credits,reason) VALUES(%s,%s,%s,%s,%s,%s)',(body.source,body.job_id,wid,w['id'],amount,reason))
    return {'status':'refunded','credits':amount}
