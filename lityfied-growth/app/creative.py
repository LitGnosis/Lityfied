"""Metered creative workspace. All provider calls happen on the server."""
import math,time,re
from uuid import UUID,uuid4
from pathlib import Path
from typing import Literal
from fastapi import APIRouter,Depends,HTTPException,Request,Query
from fastapi.responses import HTMLResponse,RedirectResponse
from pydantic import BaseModel,Field
from psycopg.types.json import Jsonb
from app.core import db,env,flag,rate
from app.clip import session,require_origin,origin
from app.billing import debit,balance
from app.queue_signal import wake
from app.film_storage import signed
from app.film_providers import openai

router=APIRouter()
class Chat(BaseModel):
    request_id:UUID
    prompt:str=Field(min_length=3,max_length=10000)
    mode:Literal['chat','promo','script','storyboard']='promo'
class Chapter(BaseModel):
    request_id:UUID
    title:str=Field(min_length=1,max_length=120)
    text:str=Field(min_length=1,max_length=4000)
    rights:Literal[True]
class Trim(BaseModel):
    film_id:UUID
    start:float=Field(ge=0,le=4.75)
    end:float=Field(gt=0,le=5)
class Promo(BaseModel):
    request_id:UUID
    title:str=Field(min_length=1,max_length=120)
    clips:list[Trim]=Field(min_length=1,max_length=6)
    caption:str=Field(default='',max_length=100)
    narration:str=Field(default='',max_length=300)
    music:bool=False
    rights:Literal[True]
class Publish(BaseModel):
    title:str=Field(min_length=1,max_length=100)
    description:str=Field(max_length=500)
    rights:Literal[True]
class Shot(BaseModel):
    scene:str=Field(max_length=110)
    lens:str=Field(max_length=20)
    move:str=Field(max_length=40)
    duration:int=Field(ge=1,le=20)
    action:str=Field(max_length=1500)
class Answer(BaseModel):
    answer:str=Field(max_length=10000)
    title:str=Field(max_length=85)
    hook:str=Field(max_length=300)
    caption:str=Field(max_length=1000)
    script:str=Field(max_length=10000)
    shots:list[Shot]=Field(max_length=12)

def moderate(text):
    result=openai('moderations',{'model':'omni-moderation-latest','input':text})
    if not result.get('results') or result['results'][0].get('flagged',True):
        raise HTTPException(422,'Content did not pass moderation')

def ready(kind):
    if not flag('CREATIVE_ENABLED'):
        raise HTTPException(503,'Creative AI is not enabled yet')
    keys=['OPENAI_API_KEY','OPENAI_MODEL']
    if kind in ('chapter','promo'):keys+=['S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY']
    from app.providers.audio import available
    if kind=='chapter' and not available():raise HTTPException(503,'Audio provider unavailable')
    if any(not env(k) for k in keys):raise HTTPException(503,'Creative provider not configured')

def units(kind,p):
    # Provisional conservative pricing: one cinema unit is a $1 pilot credit.
    # The operator must verify provider rates before enabling creative sales.
    if kind=='assistant':return 1
    if kind=='chapter':return max(1,math.ceil(len(p['text'])/500))
    return 2+math.ceil(len(p.get('narration',''))/500)

def submit(w,kind,body):
    ready(kind)
    p=body.model_dump(mode='json',exclude={'request_id'})
    n=units(kind,p);wid=w['id']
    with db() as c:
        c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(wid,))
        old=c.execute('SELECT id,kind,payload,credits,state FROM creative_jobs WHERE workspace_id=%s AND request_id=%s',(wid,body.request_id)).fetchone()
        if old:
            if old['kind']!=kind or old['payload']!=p:raise HTTPException(409,'Request ID was already used')
            return {'id':old['id'],'state':old['state'],'credits':old['credits']}
        c.execute('SELECT pg_advisory_xact_lock(761725345)')
        daily=c.execute("SELECT count(*) AS n FROM creative_jobs WHERE workspace_id=%s AND created_at>now()-interval '24 hours'",(wid,)).fetchone()['n']
        total=c.execute("SELECT COALESCE(sum(credits),0) AS n FROM creative_jobs WHERE created_at>now()-interval '24 hours'").fetchone()['n']
        if daily>=5 or total+n>int(env('CREATIVE_DAILY_GLOBAL_CREDITS','30')):raise HTTPException(429,'Daily creative generation limit reached')
        if kind=='promo':
            if p['narration'] and not __import__('app.providers.audio',fromlist=['available']).available():raise HTTPException(503,'Narration unavailable')
            if p['music'] and not env('CREATIVE_LICENSED_MUSIC_KEY'):raise HTTPException(503,'No licensed music track configured')
            for t in body.clips:
                if t.end-t.start<.25:raise HTTPException(422,'Invalid clip trim')
                f=c.execute("SELECT duration_seconds FROM films WHERE id=%s AND workspace_id=%s AND state='complete'",(t.film_id,wid)).fetchone()
                if not f or f['duration_seconds']!=5:raise HTTPException(422,'Choose your completed five-second clips')
        jid=uuid4()
        debit(c,wid,'creative:'+str(jid),n,cinema=True)
        c.execute('INSERT INTO creative_jobs(id,workspace_id,request_id,kind,payload,credits) VALUES(%s,%s,%s,%s,%s,%s)',(jid,wid,body.request_id,kind,Jsonb(p),n))
    wake('media')
    return {'id':jid,'state':'queued','credits':n}

@router.get('/creative',response_class=HTMLResponse)
def studio():return Path('web/creative.html').read_text()
@router.get('/v1/creative/config')
def config():return {'enabled':flag('CREATIVE_ENABLED'),'music':bool(env('CREATIVE_LICENSED_MUSIC_KEY')),'narration':__import__('app.providers.audio',fromlist=['available']).available()}
@router.post('/v1/creative/assistant',status_code=202)
def chat(body:Chat,request:Request,w=Depends(session)):
    require_origin(request);return submit(w,'assistant',body)
@router.post('/v1/creative/chapter',status_code=202)
def chapter(body:Chapter,request:Request,w=Depends(session)):
    require_origin(request);return submit(w,'chapter',body)
@router.post('/v1/creative/promo',status_code=202)
def promo(body:Promo,request:Request,w=Depends(session)):
    require_origin(request);return submit(w,'promo',body)
@router.get('/v1/creative/jobs')
def jobs(w=Depends(session)):
    with db() as c:
        rows=c.execute('SELECT id,kind,state,credits,result,created_at,completed_at FROM creative_jobs WHERE workspace_id=%s ORDER BY created_at DESC LIMIT 30',(w['id'],)).fetchall()
        return {'jobs':rows,'credits':balance(c,w['id'],True)}
@router.get('/v1/creative/jobs/{jid}/download')
def download(jid:UUID,w=Depends(session)):
    with db() as c:r=c.execute("SELECT output_key FROM creative_jobs WHERE id=%s AND workspace_id=%s AND state='complete'",(jid,w['id'])).fetchone()
    if not r or not r['output_key']:raise HTTPException(404,'Media not ready')
    from app.film_storage import delivery_url
    return {'url':delivery_url(r['output_key'])}
@router.post('/v1/creative/gallery/{jid}')
def publish(jid:UUID,body:Publish,request:Request,w=Depends(session)):
    require_origin(request)
    with db() as c:
        r=c.execute("SELECT 1 FROM creative_jobs WHERE id=%s AND workspace_id=%s AND kind='promo' AND state='complete'",(jid,w['id'])).fetchone()
        if not r:raise HTTPException(404,'Completed promo not found')
        c.execute("INSERT INTO creative_gallery(job_id,workspace_id,title,description,state) VALUES(%s,%s,%s,%s,'pending') ON CONFLICT(job_id) DO UPDATE SET title=excluded.title,description=excluded.description,state='pending'",(jid,w['id'],body.title,body.description))
    return {'state':'pending','message':'Submitted for human review; not public'}
@router.delete('/v1/creative/gallery/{jid}')
def withdraw(jid:UUID,request:Request,w=Depends(session)):
    if request.headers.get('origin')!=origin():raise HTTPException(403,'Invalid origin')
    with db() as c:c.execute("UPDATE creative_gallery SET state='withdrawn' WHERE job_id=%s AND workspace_id=%s",(jid,w['id']))
    return {'state':'withdrawn'}
@router.get('/v1/creative/gallery')
def gallery(q:str=Query('',max_length=100)):
    if not flag('GALLERY_ENABLED'):return {'items':[],'enabled':False}
    with db() as c:
        rows=c.execute("SELECT job_id,title,description,created_at FROM creative_gallery WHERE state='approved' AND (%s='' OR to_tsvector('simple',title||' '||description) @@ plainto_tsquery('simple',%s)) ORDER BY created_at DESC LIMIT 50",(q,q)).fetchall()
    return {'items':rows,'enabled':True}
@router.get('/v1/creative/gallery/{jid}/watch')
def watch(jid:UUID):
    if not flag('GALLERY_ENABLED'):raise HTTPException(404,'Gallery unavailable')
    with db() as c:
        r=c.execute("SELECT j.output_key FROM creative_gallery g JOIN creative_jobs j ON j.id=g.job_id WHERE g.job_id=%s AND g.state='approved' AND j.state='complete'",(jid,)).fetchone()
    if not r:raise HTTPException(404,'Video not public')
    from app.film_storage import client,bucket
    url=client().generate_presigned_url('get_object',Params={'Bucket':bucket(),'Key':r['output_key']},ExpiresIn=60)
    return RedirectResponse(url,status_code=303)

@router.get('/v1/creative/trends')
def trends(w=Depends(session)):
    # Official regional YouTube chart; not an assertion about TikTok or all social media.
    import httpx
    key=env('YOUTUBE_DATA_API_KEY')
    if not key:raise HTTPException(503,'Trend source not configured')
    with db() as c:allowed=rate(c,'creative-trends-global',20,3600)
    if not allowed:raise HTTPException(429,'Trend quota reached')
    try:
        r=httpx.get('https://www.googleapis.com/youtube/v3/videos',params={'part':'snippet','chart':'mostPopular','regionCode':'US','maxResults':10,'key':key},timeout=10);r.raise_for_status()
        data=r.json()
    except httpx.HTTPError:raise HTTPException(503,'Trend source unavailable') from None
    return {'source':'YouTube Data API · US mostPopular chart','retrieved_at':int(time.time()),'items':[{'title':x['snippet']['title'],'channel':x['snippet']['channelTitle'],'url':'https://www.youtube.com/watch?v='+x['id']} for x in data.get('items',[]) if re.fullmatch(r'[A-Za-z0-9_-]{11}',x.get('id',''))]}
