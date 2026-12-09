"""Authenticated V2 pilot routes. No public GPU credentials, raw object keys or Stripe calls."""
from typing import Literal
from uuid import UUID, uuid4
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, model_validator
from psycopg.types.json import Jsonb
from app.core import db, env, flag, rate
from app.clip import session, require_origin
from app import prepayment, film_storage as storage
from app.creative import moderate
from app.queue_signal import wake
from app.providers import runpod_client as rp

router = APIRouter(prefix='/v1/unified/advanced', tags=['advanced-media'])
LOCK = 761725369
FEATURES = {'music':'ADVANCED_MUSIC_ENABLED','lip_sync':'ADVANCED_LIP_SYNC_ENABLED'}
NAMES = {'music':'song.mp3','lip_sync':'dialogue.mp4'}
ACTIVE = ('queued','submitting','submitted','uncertain')

class BaseJob(BaseModel):
    model_config = ConfigDict(extra='forbid')
    request_id: UUID
    seed: int = Field(default=42, strict=True, ge=0, lt=2**32)
    max_credits: int = Field(default=2,strict=True,ge=1,le=10)

class MusicJob(BaseJob):
    prompt: str = Field(min_length=1, max_length=1000)
    lyrics: str = Field(default='', max_length=2500)
    seconds: int = Field(default=30, strict=True, ge=15, le=120)
    instrumental: bool = Field(default=False, strict=True)
    rights_confirmed: Literal[True]
    @model_validator(mode='after')
    def check_lyrics(self):
        if not self.prompt.strip() or self.instrumental == bool(self.lyrics.strip()):
            raise ValueError('Vocal music requires lyrics; instrumental music cannot include lyrics')
        return self

class LipSyncJob(BaseJob):
    portrait_job_id: UUID
    audio_job_id: UUID
    rights_confirmed: Literal[True]


def configured():
    from app.runpod_budget import ready
    return rp.configured() and storage.configured() and bool(env('S3_ENDPOINT')) and ready()


def enabled(kind):
    from app.core_launch import permitted
    return permitted(kind) and flag('ADVANCED_MEDIA_ENABLED') and flag(FEATURES[kind]) and configured()


def limit(name, default, maximum):
    try: return max(1,min(maximum,int(env(name,str(default)))))
    except ValueError: raise HTTPException(503,'Invalid advanced-media limits') from None


def public(row):
    state=row['state']; jid=str(row['id'])
    return {'id':jid,'kind':row['kind'],'state':state,'created_at':row['created_at'],
            'finished_at':row['finished_at'], 'result':row['result'] if state=='complete' else None,
            'error':row['error'], 'status_url':f'/v1/unified/advanced/jobs/{jid}',
            'download_url':f'/v1/unified/advanced/jobs/{jid}/download' if state=='complete' else None}


def owned_source(c,wid,jid,kind,asset):
    # Only server-generated, completed, tenant-owned unified jobs may be inputs.
    # Never accept an R2 key or URL supplied by the browser.
    kinds=('photo','photo_edit') if kind=='portrait' else ('voice',)
    row=c.execute('SELECT kind,result FROM unified_jobs WHERE id=%s AND workspace_id=%s AND state=\'complete\' AND kind=ANY(%s)',(jid,wid,list(kinds))).fetchone()
    result=(row or {}).get('result') or {}
    if not row or asset not in result.get('assets',[]): raise HTTPException(404,'Source media unavailable')
    if result.get('storage') in ('private_database','native_database'):
        raise HTTPException(409,'Source is in the older database pilot. Generate it again with R2 storage enabled.')
    return f'unified/{wid}/{jid}/{asset}'


def find_request(c,wid,rid):
    return c.execute('SELECT * FROM advanced_media_jobs WHERE workspace_id=%s AND request_id=%s',(wid,rid)).fetchone()


def check_repeat(row,kind,payload):
    if row['kind']!=kind or row['payload']!=payload: raise HTTPException(409,'Request ID reused with different inputs')
    return public(row)


def submit(kind,body,w):
    from app import billing,core_launch
    core_launch.require(kind,w)
    cost=core_launch.advanced_units(kind,getattr(body,'seconds',30))
    if cost>body.max_credits:raise HTTPException(409,'Quote exceeds approved credits')
    wid=w['id']; payload=body.model_dump(mode='json',exclude={'request_id','max_credits'})
    with db() as c:
        current=c.execute('SELECT * FROM workspaces WHERE id=%s',(wid,)).fetchone()
        if not current or not prepayment.can_generate(current) or not core_launch.permitted(kind,current): raise HTTPException(403,'Advanced media is available to invited pilot accounts only')
        old=find_request(c,wid,body.request_id)
        if old:return check_repeat(old,kind,payload)
        if not enabled(kind):raise HTTPException(503,'Advanced media feature is not enabled')
        if kind=='music' and body.seconds>limit('ADVANCED_MAX_MUSIC_SECONDS',30,120):raise HTTPException(422,'Song exceeds current pilot duration')
        # Bound even moderation requests; commit this rate bucket before external I/O.
        allowed=rate(c,'advanced-submit:'+str(wid),10,3600)
        if not allowed: raise HTTPException(429,'Too many submission attempts')
    if kind=='music':
        # Reuse the app's existing moderation service; no new vendor is introduced.
        moderate(body.prompt+'\n'+body.lyrics)
    with db() as c:
        c.execute('SELECT pg_advisory_xact_lock(%s)',(LOCK,))
        current=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone()
        if not current or not prepayment.can_generate(current) or not core_launch.permitted(kind,current):raise HTTPException(403,'Pilot access unavailable')
        old=find_request(c,wid,body.request_id)
        if old:return check_repeat(old,kind,payload)
        if not enabled(kind):raise HTTPException(503,'Advanced media feature is not enabled')
        if c.execute("SELECT 1 FROM advanced_media_jobs WHERE workspace_id=%s AND state=ANY(%s)",(wid,list(ACTIVE))).fetchone():raise HTTPException(409,'Existing job active or awaiting operator review')
        if c.execute("SELECT count(*) AS n FROM advanced_media_jobs WHERE workspace_id=%s AND created_at>=now()-interval '24 hours'",(wid,)).fetchone()['n']>=limit('ADVANCED_DAILY_ACCOUNT_LIMIT',2,5):raise HTTPException(429,'Account daily limit reached')
        if c.execute("SELECT count(*) AS n FROM advanced_media_jobs WHERE created_at>=now()-interval '24 hours'").fetchone()['n']>=limit('ADVANCED_DAILY_GLOBAL_LIMIT',3,20):raise HTTPException(429,'Global daily limit reached')
        keys={}
        if kind=='lip_sync':
            keys={'input_key':owned_source(c,wid,body.portrait_job_id,'portrait','photo.jpg'),
                  'audio_key':owned_source(c,wid,body.audio_job_id,'audio','voice.mp3')}
        jid=uuid4()
        prepayment.grant(c,current)
        billing.debit(c,wid,'advanced:'+str(jid),cost,cinema=True)
        row=c.execute('INSERT INTO advanced_media_jobs(id,workspace_id,request_id,kind,payload,input_keys) VALUES(%s,%s,%s,%s,%s,%s) RETURNING *',(jid,wid,body.request_id,kind,Jsonb(payload),Jsonb(keys))).fetchone()
    wake('advanced-media')
    return public(row)

@router.get('/config')
def config(response:Response,w=Depends(session)):
    response.headers['Cache-Control']='private, no-store'
    from app.core_launch import permitted
    invited=prepayment.invited(w)
    access=prepayment.can_generate(w)
    account_limit=limit('ADVANCED_DAILY_ACCOUNT_LIMIT',2,5)
    global_limit=limit('ADVANCED_DAILY_GLOBAL_LIMIT',3,20)
    with db() as c:
        count=c.execute("SELECT count(*) AS n FROM advanced_media_jobs WHERE workspace_id=%s AND created_at>=now()-interval '24 hours'",(w['id'],)).fetchone()['n']
        total=c.execute("SELECT count(*) AS n FROM advanced_media_jobs WHERE created_at>=now()-interval '24 hours'").fetchone()['n']
    return {'music_enabled':access and permitted('music',w) and enabled('music'),'lip_sync_enabled':access and permitted('lip_sync',w) and enabled('lip_sync'),
            'music_max_seconds':limit('ADVANCED_MAX_MUSIC_SECONDS',30,120),'lip_sync_max_seconds':30,
            'access':'invitation_only','invited':invited,'daily_limit':account_limit,
            'daily_remaining':max(0,min(account_limit-count,global_limit-total)),'payment_enabled':False}

@router.post('/music',status_code=202)
def music(body:MusicJob,request:Request,w=Depends(session)):
    require_origin(request)
    return submit('music',body,w)

@router.post('/lip-sync',status_code=202)
def lip_sync(body:LipSyncJob,request:Request,w=Depends(session)):
    require_origin(request)
    return submit('lip_sync',body,w)

@router.get('/jobs')
def jobs(response:Response,w=Depends(session)):
    response.headers['Cache-Control']='private, no-store'
    with db() as c:
        rows=c.execute('SELECT * FROM advanced_media_jobs WHERE workspace_id=%s ORDER BY created_at DESC LIMIT 50',(w['id'],)).fetchall()
    return {'jobs':[public(r) for r in rows]}

def owned_job(jid,wid):
    with db() as c:row=c.execute('SELECT * FROM advanced_media_jobs WHERE id=%s AND workspace_id=%s',(jid,wid)).fetchone()
    if not row:raise HTTPException(404,'Job not found')
    return row

@router.get('/jobs/{jid}')
def status(jid:UUID,response:Response,w=Depends(session)):
    response.headers['Cache-Control']='private, no-store'
    return public(owned_job(jid,w['id']))

@router.get('/jobs/{jid}/download')
def download(jid:UUID,response:Response,w=Depends(session)):
    response.headers['Cache-Control']='private, no-store'
    row=owned_job(jid,w['id'])
    if row['state']!='complete':raise HTTPException(409,'Media is not ready')
    expected=f'unified/{w["id"]}/advanced/{jid}/{NAMES[row["kind"]]}'
    if row['output_key']!=expected:raise HTTPException(503,'Media metadata unavailable')
    # Always private; intentionally bypass any public-delivery flag.
    return {'url':storage.signed(expected),'expires_seconds':900,'mime':row['result']['mime']}

@router.get('/jobs/{jid}/preview')
def preview(jid:UUID,request:Request,w=Depends(session)):
    """Private same-origin streaming, including single byte ranges for seeking."""
    import re
    from fastapi.responses import StreamingResponse
    from botocore.exceptions import ClientError
    row=owned_job(jid,w['id'])
    if row['state']!='complete':raise HTTPException(409,'Media is not ready')
    name=NAMES[row['kind']]
    key=f'unified/{w["id"]}/advanced/{jid}/{name}'
    mime='audio/mpeg' if row['kind']=='music' else 'video/mp4'
    if row['output_key']!=key:raise HTTPException(503,'Media metadata unavailable')
    headers={'Cache-Control':'private, no-store','Accept-Ranges':'bytes','Content-Disposition':f'inline; filename="{name}"','X-Content-Type-Options':'nosniff'}
    try:
        client=storage.client()
        size=client.head_object(Bucket=storage.bucket(),Key=key)['ContentLength']
        if not 0<size<=100_000_000:raise HTTPException(503,'Media size unavailable')
        params={'Bucket':storage.bucket(),'Key':key}
        requested=request.headers.get('range')
        code=200
        if requested:
            m=re.fullmatch(r'bytes=(\d{0,12})-(\d{0,12})',requested)
            if not m or not any(m.groups()):raise HTTPException(416,'Invalid range',headers={'Content-Range':f'bytes */{size}'})
            a,b=m.groups()
            if a:start,end=int(a),min(int(b) if b else size-1,size-1)
            else:start,end=max(0,size-int(b)),size-1
            if start>=size or start>end:raise HTTPException(416,'Range unavailable',headers={'Content-Range':f'bytes */{size}'})
            params['Range']=f'bytes={start}-{end}'
            headers['Content-Range']=f'bytes {start}-{end}/{size}'
            code=206
        obj=client.get_object(**params)
        headers['Content-Length']=str(obj['ContentLength'])
    except ClientError:raise HTTPException(503,'Media storage unavailable') from None
    body=obj['Body']
    def stream():
        try:
            yield from body.iter_chunks(chunk_size=262144)
        finally:body.close()
    return StreamingResponse(stream(),status_code=code,media_type=mime,headers=headers)
