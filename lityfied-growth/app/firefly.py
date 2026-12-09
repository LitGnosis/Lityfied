"""Tenant-isolated Firefly queue, credit reservation, authenticated asset access."""
import base64,io,hashlib,time,logging
from uuid import UUID,uuid4
from typing import Literal
from pathlib import Path
from PIL import Image
from pydantic import BaseModel,Field,model_validator
from fastapi import APIRouter,Depends,HTTPException,Request
from fastapi.responses import HTMLResponse
from psycopg.types.json import Jsonb
from app.core import db,env,flag
from app.clip import session,require_origin
from app import billing,adobe,prepayment,film_storage as storage
from app.queue_signal import wake,wait
router=APIRouter()
log=logging.getLogger(__name__)

class Brief(BaseModel):
    request_id:UUID
    operation:Literal['generate','fill','expand']
    prompt:str=Field(default='',max_length=1024)
    width:int=Field(default=2048,ge=512,le=4096)
    height:int=Field(default=2048,ge=512,le=4096)
    content_class:Literal['photo','art']='photo'
    strength:int=Field(default=50,ge=1,le=100)
    source:str|None=Field(default=None,max_length=1400000)
    mask:str|None=Field(default=None,max_length=1400000)
    style:str|None=Field(default=None,max_length=1400000)
    structure:str|None=Field(default=None,max_length=1400000)
    rights:Literal[True]
    max_credits:int=Field(ge=1,le=100)
    @model_validator(mode='after')
    def valid(self):
        if self.operation in ('generate','fill') and not self.prompt.strip():raise ValueError('Prompt required')
        if self.operation=='generate' and (self.source or self.mask):raise ValueError('Use style or structure references')
        if self.operation!='generate' and (not self.source or self.style or self.structure):raise ValueError('Source required; references only for generation')
        if (self.operation=='fill')!=bool(self.mask):raise ValueError('Fill requires a mask; other operations do not')
        if self.width*self.height>16_777_216:raise ValueError('Image too large')
        if sum(len(x or '') for x in (self.source,self.mask,self.style,self.structure))>1800000:raise ValueError('Combined input exceeds upload limit')
        return self

def config():
    return {'enabled':flag('LEGACY_MEDIA_PROVIDERS_ENABLED') and flag('ADOBE_FIREFLY_ENABLED') and all(env(k) for k in ('ADOBE_CLIENT_ID','ADOBE_CLIENT_SECRET','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY')),'credits':int(env('ADOBE_IMAGE_CREDITS','3'))}

def image(raw,mask=False):
    b=base64.b64decode(raw,validate=True)
    with Image.open(io.BytesIO(b)) as im:
        if im.format not in ('JPEG','PNG','WEBP') or im.width*im.height>12_000_000 or getattr(im,'n_frames',1)!=1:raise ValueError('Unsupported input image')
        out=io.BytesIO()
        im.convert('L' if mask else 'RGB').save(out,format='PNG' if mask else 'JPEG',**({} if mask else {'quality':92}))
        return out.getvalue(),im.size

@router.get('/firefly',response_class=HTMLResponse)
def page():return Path('web/firefly.html').read_text()

@router.get('/v1/firefly/config')
def public_config():return config()

@router.get('/v1/firefly/jobs')
def list_jobs(w=Depends(session)):
    with db() as c:
        return {'credits':billing.balance(c,w['id'],True),'jobs':c.execute('SELECT id,operation,state,credits,error,created_at FROM firefly_jobs WHERE workspace_id=%s ORDER BY created_at DESC LIMIT 30',(w['id'],)).fetchall()}

@router.post('/v1/firefly/jobs',status_code=202)
def create(body:Brief,request:Request,w=Depends(session)):
    require_origin(request)
    cfg=config();cost=cfg['credits']
    if not cfg['enabled'] or not 1<=cost<=100:raise HTTPException(503,'Firefly is not enabled')
    if cost>body.max_credits:raise HTTPException(409,'Credit quote changed')
    p=body.model_dump(mode='json',exclude={'request_id','max_credits','rights'})
    inputs={};sizes={}
    try:
        for role in ('source','mask','style','structure'):
            if p.pop(role):
                inputs[role],sizes[role]=image(getattr(body,role),role=='mask')
        if 'mask' in sizes and sizes['mask']!=sizes['source']:raise ValueError('Mask must match source dimensions')
        if body.operation=='expand' and (body.width<sizes['source'][0] or body.height<sizes['source'][1] or (body.width,body.height)==sizes['source']):raise ValueError('Expand dimensions must increase')
    except Exception:raise HTTPException(422,'Invalid input image or dimensions') from None
    p['input_hashes']={k:hashlib.sha256(v).hexdigest() for k,v in inputs.items()}
    wid=w['id']
    with db() as c:
        member=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone()
        old=c.execute('SELECT id,state,credits,payload FROM firefly_jobs WHERE workspace_id=%s AND request_id=%s',(wid,body.request_id)).fetchone()
        if old:
            if old['payload']!=p:raise HTTPException(409,'Request ID reused')
            return {k:old[k] for k in ('id','state','credits')}
        if not prepayment.can_generate(member):raise HTTPException(403,'AI access requires an invitation or active membership')
        prepayment.grant(c,member)
        c.execute('SELECT pg_advisory_xact_lock(761725349)')
        if c.execute("SELECT 1 FROM firefly_jobs WHERE workspace_id=%s AND state IN ('queued','running','uncertain')",(wid,)).fetchone():raise HTTPException(409,'Existing Firefly job in progress or review')
        used=c.execute("SELECT coalesce(sum(credits),0) AS n FROM firefly_jobs WHERE created_at>now()-interval '24 hours'").fetchone()['n']
        if used+cost>int(env('ADOBE_DAILY_GLOBAL_CREDITS','30')):raise HTTPException(429,'Firefly daily cap reached')
        jid=uuid4()
        billing.debit(c,wid,'firefly:'+str(jid),cost,cinema=True)
        c.execute('INSERT INTO firefly_jobs(id,workspace_id,request_id,operation,payload,credits) VALUES(%s,%s,%s,%s,%s,%s)',(jid,wid,body.request_id,body.operation,Jsonb(p),cost))
        for role,raw in inputs.items():c.execute('INSERT INTO firefly_inputs(job_id,role,data) VALUES(%s,%s,%s)',(jid,role,raw))
    wake('firefly')
    return {'id':jid,'state':'queued','credits':cost}

def output_key(j):return f"firefly/{j['workspace_id']}/{j['id']}/photo.jpg"

@router.get('/v1/firefly/jobs/{jid}/download')
def download(jid:UUID,w=Depends(session)):
    with db() as c:j=c.execute("SELECT * FROM firefly_jobs WHERE id=%s AND workspace_id=%s AND state='complete'",(jid,w['id'])).fetchone()
    if not j:raise HTTPException(404,'Completed Firefly image not found')
    return {'url':storage.signed(output_key(j))}

def settle(j,state,error=None):
    with db() as c:
        row=c.execute("UPDATE firefly_jobs SET state=%s,error=%s,finished_at=now() WHERE id=%s AND state='running' RETURNING id",(state,error,j['id'])).fetchone()
        if row and state=='failed':billing.reverse_debit(c,j['workspace_id'],'firefly:'+str(j['id']),cinema=True)
        if row and state in ('complete','failed'):c.execute('DELETE FROM firefly_inputs WHERE job_id=%s',(j['id'],))

def work_one():
    with db() as c:
        c.execute("UPDATE firefly_jobs SET state='uncertain',error='Worker interrupted; paid outcome requires review',finished_at=now() WHERE state='running' AND started_at<now()-interval '30 minutes'")
        j=c.execute("""WITH candidate AS (SELECT id FROM firefly_jobs WHERE state='queued' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
          UPDATE firefly_jobs f SET state='running',started_at=now() FROM candidate WHERE f.id=candidate.id RETURNING f.*""").fetchone()
        if not j:return False
        inputs=c.execute('SELECT role,data FROM firefly_inputs WHERE job_id=%s',(j['id'],)).fetchall()
        hold=c.execute('SELECT billing_hold FROM workspaces WHERE id=%s',(j['workspace_id'],)).fetchone()['billing_hold']
    submitted=False
    try:
        if hold or not config()['enabled']:raise adobe.Rejected('Generation disabled or billing hold')
        ids={r['role']:adobe.upload(bytes(r['data']),'image/png' if r['role']=='mask' else 'image/jpeg') for r in inputs}
        submitted=True
        task=adobe.submit(j['operation'],j['payload'],ids)
        with db() as c:c.execute('UPDATE firefly_jobs SET provider_job_id=%s WHERE id=%s',(task,j['id']))
        deadline=time.monotonic()+600
        while time.monotonic()<deadline:
            result=adobe.status(task)
            if result['status']=='failed':
                settle(j,'failed','Adobe confirmed failure');return True
            if result['status']=='succeeded':
                raw=adobe.download(result['result']['outputs'][0]['image']['url'])
                storage.put_bytes(output_key(j),raw,'image/jpeg')
                settle(j,'complete');return True
            time.sleep(4)
        raise TimeoutError('Firefly completion unknown')
    except adobe.Rejected:settle(j,'failed','Provider rejected request')
    except Exception as e:
        settle(j,'uncertain' if submitted else 'failed',type(e).__name__)
        log.warning('Firefly job %s: %s',j['id'],type(e).__name__)
    return True


def run():
    while True:
        try:
            if not work_one():wait('firefly')
        except Exception as exc:
            log.warning('Firefly worker loop: %s',type(exc).__name__)
            time.sleep(5)
