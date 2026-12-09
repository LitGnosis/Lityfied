"""Optional owner-selected publishing webhook. No platform posting by default."""
import hashlib,hmac,json
from uuid import UUID
import httpx
from app.core import env,flag,enqueue,db
from app.providers.common import checked_url
from app.film_storage import signed
from fastapi import APIRouter,Depends,HTTPException,Request
from pydantic import BaseModel
from typing import Literal
from app.clip import session,require_origin
router=APIRouter(prefix='/v1/social')
def webhook_url():return env('SOCIAL_PUBLISH_WEBHOOK_URL') or env('SOCIAL_WEBHOOK_URL')

def enabled_for(wid):
    try:
        return (flag('SOCIAL_PUBLISH_ENABLED') and UUID(env('SOCIAL_PUBLISH_WORKSPACE_ID'))==UUID(str(wid)) and len(env('SOCIAL_WEBHOOK_SECRET'))>=32
                and bool(checked_url(webhook_url(),{s.strip().lower() for s in env('SOCIAL_WEBHOOK_HOSTS').split(',') if s.strip()})))
    except (ValueError,RuntimeError,TypeError):return False

def queue(c,wid,kind,id,triggered=False):
    if enabled_for(wid) and (triggered or flag('SOCIAL_AUTO_ON_COMPLETION')):
        enqueue(c,wid,'social_publish',{'source':kind,'asset_id':str(id)},'social:'+kind+':'+str(id))

def deliver(j):
    wid=j['workspace_id'];p=j['payload']
    if not enabled_for(wid):return
    with db() as c:
        w=c.execute('SELECT billing_hold FROM workspaces WHERE id=%s',(wid,)).fetchone()
        if not w or w['billing_hold']:return
        if p['source']=='film':
            row=c.execute("SELECT title,output_key FROM films WHERE id=%s AND workspace_id=%s AND state='complete'",(p['asset_id'],wid)).fetchone()
            if not row:return
            key=row['output_key'];title=row['title']
        elif p['source']=='unified':
            row=c.execute("SELECT payload,result FROM unified_jobs WHERE id=%s AND workspace_id=%s AND state='complete' AND kind='video'",(p['asset_id'],wid)).fetchone()
            if not row or 'final.mp4' not in (row['result'] or {}).get('assets',[]):return
            key=f"unified/{wid}/{p['asset_id']}/final.mp4";title=row['payload']['title']
        else:raise ValueError('Invalid source')
    raw=json.dumps({'event':'video.ready','delivery_id':str(j['id']),'asset_id':p['asset_id'],'title':title,'download_url':signed(key),'expires_in':900},separators=(',',':')).encode()
    sig=hmac.new(env('SOCIAL_WEBHOOK_SECRET').encode(),raw,hashlib.sha256).hexdigest()
    with httpx.Client(timeout=30,follow_redirects=False,trust_env=False) as c:
        r=c.post(webhook_url(),content=raw,headers={'Content-Type':'application/json','X-Lityfied-Signature':'sha256='+sig,'Idempotency-Key':str(j['id'])})
        r.raise_for_status()

class PublishRequest(BaseModel):
    source:Literal['film','unified']
    asset_id:UUID
@router.get('/config')
def config(w=Depends(session)):
    return {'webhook_enabled':enabled_for(w['id']),'auto_on_completion':flag('SOCIAL_AUTO_ON_COMPLETION'),'oauth_configured':{k:bool(env(v)) for k,v in {'youtube':'YOUTUBE_CLIENT_ID','tiktok':'TIKTOK_CLIENT_KEY','x':'X_API_KEY','meta':'META_APP_ID','snapchat':'SNAPCHAT_CLIENT_ID'}.items()},'native_oauth_posting':False}
@router.post('/publish',status_code=202)
def trigger(body:PublishRequest,request:Request,w=Depends(session)):
    require_origin(request)
    if not enabled_for(w['id']) or w['billing_hold']:raise HTTPException(503,'Publishing not enabled for workspace')
    with db() as c:
        if body.source=='film':
            row=c.execute("SELECT id FROM films WHERE id=%s AND workspace_id=%s AND state='complete' AND output_key IS NOT NULL",(body.asset_id,w['id'])).fetchone()
        else:
            row=c.execute("SELECT id FROM unified_jobs WHERE id=%s AND workspace_id=%s AND state='complete' AND kind='video' AND result->'assets' ? 'final.mp4'",(body.asset_id,w['id'])).fetchone()
        if not row:raise HTTPException(404,'Completed video not found')
        queue(c,w['id'],body.source,body.asset_id,triggered=True)
    return {'accepted':True,'asset_id':str(body.asset_id),'note':'Webhook queued; platform publication not confirmed'}
