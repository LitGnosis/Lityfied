"""Tenant-scoped manuscript intake, indexed retrieval and source-coverage timing plan."""
from uuid import UUID
from fastapi import APIRouter,Depends,HTTPException,Request,Query
from app.core import db,rate
from app.clip import session,require_origin
from app.projects import own
from app.manuscript_contract import ManuscriptInput,TimelineInput,split_source,plan_timeline,checksum

router=APIRouter(prefix='/v1/manuscripts')
def get(c,mid,wid):
    r=c.execute('SELECT * FROM cinema_manuscripts WHERE id=%s AND workspace_id=%s',(mid,wid)).fetchone()
    if not r:raise HTTPException(404,'Manuscript not found')
    return r

@router.get('')
def list_all(w=Depends(session)):
    with db() as c:return c.execute('SELECT id,project_id,title,word_count,character_count,created_at FROM cinema_manuscripts WHERE workspace_id=%s ORDER BY created_at DESC',(w['id'],)).fetchall()

@router.post('')
def upload(body:ManuscriptInput,request:Request,w=Depends(session)):
    require_origin(request)
    if not body.rights:raise HTTPException(422,'Confirm manuscript rights')
    try:chunks,words=split_source(body.text);sha=checksum(body.text)
    except ValueError as exc:raise HTTPException(422,str(exc))
    wid=w['id']
    with db() as c:
        c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(wid,))
        own(c,body.project_id,wid)
        old=c.execute('SELECT id,project_id,checksum FROM cinema_manuscripts WHERE id=%s AND workspace_id=%s',(body.id,wid)).fetchone()
        if old:
            if old['project_id']!=body.project_id or old['checksum']!=sha:raise HTTPException(409,'Manuscript ID already used')
            return {'id':old['id'],'duplicate':True}
        if not rate(c,'manuscript:'+str(wid),3,3600):raise HTTPException(429,'Hourly import limit')
        if c.execute('SELECT count(*) AS n FROM cinema_manuscripts WHERE workspace_id=%s',(wid,)).fetchone()['n']>=3:raise HTTPException(429,'Manuscript library limit reached')
        r=c.execute('INSERT INTO cinema_manuscripts(id,workspace_id,project_id,title,checksum,word_count,character_count) VALUES(%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id',(body.id,wid,body.project_id,body.title,sha,words,len(body.text))).fetchone()
        if not r:raise HTTPException(409,'Manuscript ID conflict')
        for i,s in enumerate(chunks):c.execute('INSERT INTO cinema_manuscript_chunks(manuscript_id,ordinal,heading,source_text,words) VALUES(%s,%s,%s,%s,%s)',(body.id,i,s['heading'],s['source_text'],s['words']))
    return {'id':body.id,'words':words,'chunks':len(chunks)}

@router.get('/{mid}/search')
def search(mid:UUID,q:str=Query(min_length=2,max_length=160),w=Depends(session)):
    with db() as c:
        get(c,mid,w['id'])
        return c.execute("""SELECT ordinal,heading,ts_headline('simple',source_text,plainto_tsquery('simple',%s),'MaxWords=45,MinWords=15,StartSel=[,StopSel=]') AS excerpt
          FROM cinema_manuscript_chunks WHERE manuscript_id=%s AND to_tsvector('simple',source_text) @@ plainto_tsquery('simple',%s)
          ORDER BY ts_rank_cd(to_tsvector('simple',source_text),plainto_tsquery('simple',%s)) DESC,ordinal LIMIT 12""",(q,mid,q,q)).fetchall()

@router.get('/{mid}/source/{ordinal}')
def source(mid:UUID,ordinal:int,w=Depends(session)):
    with db() as c:
        get(c,mid,w['id'])
        r=c.execute('SELECT ordinal,heading,source_text,words FROM cinema_manuscript_chunks WHERE manuscript_id=%s AND ordinal=%s',(mid,ordinal)).fetchone()
    if not r:raise HTTPException(404,'Source segment not found')
    return r

@router.post('/{mid}/timeline')
def timeline(mid:UUID,body:TimelineInput,request:Request,w=Depends(session)):
    require_origin(request)
    with db() as c:
        m=get(c,mid,w['id'])
        chunks=c.execute('SELECT heading,source_text,words FROM cinema_manuscript_chunks WHERE manuscript_id=%s ORDER BY ordinal',(mid,)).fetchall()
    try:p=plan_timeline(chunks,body.minutes,body.shot_seconds)
    except ValueError as exc:raise HTTPException(422,str(exc))
    return {'title':m['title'],**p}
