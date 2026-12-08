"""Additive LeadDesk settings, verification and page-scoped CRM delivery."""
import secrets
from uuid import UUID
from fastapi import APIRouter,Depends,HTTPException,Request
from pydantic import BaseModel,Field,field_validator
from app.core import db,env,flag,digest,rate,enqueue,allowed_url,ensure_billing
from app.clip import require_origin
from app.communications import email_provider
import httpx

class Verify(BaseModel):
    token:str=Field(min_length=32,max_length=128)
class Settings(BaseModel):
    owner_alert_enabled:bool=True
    customer_reply_enabled:bool=False
    reply_subject:str=Field(default='We received your inquiry',min_length=1,max_length=120)
    reply_body:str=Field(default='Thank you for contacting us. We will be in touch shortly.',min_length=1,max_length=2000)
    @field_validator('reply_subject')
    @classmethod
    def subject(cls,v):
        if '\r' in v or '\n' in v:raise ValueError('Invalid subject')
        return v
class Hook(BaseModel):
    url:str=Field(min_length=10,max_length=2048)

def enabled():
    return flag('LEADDESK_PHASE1_ENABLED')
def require_enabled():
    if not enabled():raise HTTPException(503,'LeadDesk Phase 1 not enabled')
def verified(w):
    return bool(w.get('owner_email_verified_at') and w.get('verified_owner_email')==w['owner_email'].strip().lower())
def require_verified(w):
    if not verified(w):raise HTTPException(403,'Verify business email first')
def own(c,w,pid,lock=False):
    row=c.execute('SELECT id FROM pages WHERE workspace_id=%s AND id=%s'+(' FOR UPDATE' if lock else ''),(w,pid)).fetchone()
    if not row:raise HTTPException(404,'Page not found')
    return row
def quota(c,w):
    return rate(c,'ld-mail:'+str(w),int(env('LEADDESK_DAILY_EMAIL_LIMIT','50')),86400) and rate(c,'ld-mail-global',int(env('LEADDESK_GLOBAL_EMAIL_LIMIT','90')),86400)

def queue_lead(c,wid,pid,lid):
    """Called inside the existing lead insertion transaction."""
    w=c.execute('SELECT * FROM workspaces WHERE id=%s',(wid,)).fetchone()
    p=c.execute('SELECT * FROM leaddesk_page_notifications WHERE workspace_id=%s AND page_id=%s',(wid,pid)).fetchone()
    p=p or Settings().model_dump()
    base={'lead_id':lid,'page_id':str(pid),'leaddesk_phase1':True,'verified_email':w.get('verified_owner_email')}
    if verified(w):
        for kind,on in [('owner_email',p['owner_alert_enabled']),('reply_email',p['customer_reply_enabled'])]:
            if not on:continue
            payload=dict(base)
            if kind=='reply_email':payload.update(subject=p['reply_subject'],body=p['reply_body'])
            if quota(c,wid):enqueue(c,wid,kind,payload,lid+':'+kind)
            else:
                from psycopg.types.json import Jsonb
                c.execute("INSERT INTO jobs(workspace_id,kind,payload,dedupe,state,error) VALUES(%s,%s,%s,%s,'dead','Daily email limit reached') ON CONFLICT(dedupe) DO NOTHING",(wid,kind,Jsonb(payload),lid+':'+kind))
        for kind in ('owner_sms','reply_sms'):
            if flag('SMS_ENABLED'):enqueue(c,wid,kind,base,lid+':'+kind)
    for h in c.execute('SELECT id,page_id FROM webhooks WHERE workspace_id=%s AND active AND (page_id IS NULL OR page_id=%s)',(wid,pid)).fetchall():
        if h['page_id'] is not None and not verified(w):continue
        hid=str(h['id']);enqueue(c,wid,'webhook',dict(base,hook_id=hid),lid+':hook:'+hid)

def build_router(auth):
    router=APIRouter(prefix='/v1/leaddesk')
    @router.get('/email/status')
    def status(w=Depends(auth)):
        return {'enabled':enabled(),'email':w['owner_email'],'verified':verified(w)}
    @router.post('/email/request-verification')
    def request_code(w=Depends(auth)):
        require_enabled()
        # Verification uses Resend directly with a bounded budget and no token logging.
        if email_provider()!='resend' or not env('RESEND_API_KEY') or not env('MAIL_FROM'):raise HTTPException(503,'Verification email service unavailable')
        email=w['owner_email'].strip().lower();wid=w['id'];token=secrets.token_urlsafe(32)
        with db() as c:
            ok=rate(c,'ld-verify:'+str(wid),3,3600) and quota(c,wid)
            if ok:
                current=c.execute('SELECT owner_email FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone()
                if current['owner_email'].strip().lower()!=email:raise HTTPException(409,'Owner email changed')
                c.execute('UPDATE leaddesk_email_verifications SET used_at=now() WHERE workspace_id=%s AND used_at IS NULL',(wid,))
                c.execute("INSERT INTO leaddesk_email_verifications(workspace_id,email,token_hash,expires_at) VALUES(%s,%s,%s,now()+interval '30 minutes')",(wid,email,digest('leaddesk:'+token)))
        if not ok:raise HTTPException(429,'Verification limit reached')
        try:
            with httpx.Client(timeout=15,trust_env=False,follow_redirects=False) as client:
                r=client.post('https://api.resend.com/emails',headers={'Authorization':'Bearer '+env('RESEND_API_KEY')},json={'from':env('MAIL_FROM'),'to':[email],'subject':'Verify your Lityfied business email','text':'Enter this token in LeadDesk within 30 minutes:\n\n'+token+'\n\nIgnore this email if you did not request it.'});r.raise_for_status()
        except httpx.HTTPError:raise HTTPException(503,'Verification email could not be sent') from None
        return {'sent':True}
    @router.post('/email/verify')
    def verify(body:Verify,w=Depends(auth)):
        require_enabled();wid=w['id']
        with db() as c:ok=rate(c,'ld-confirm:'+str(wid),10,900)
        if not ok:raise HTTPException(429,'Too many attempts')
        with db() as c:
            current=c.execute('SELECT owner_email FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone();email=current['owner_email'].strip().lower()
            row=c.execute('UPDATE leaddesk_email_verifications SET used_at=now() WHERE workspace_id=%s AND email=%s AND token_hash=%s AND used_at IS NULL AND expires_at>now() RETURNING id',(wid,email,digest('leaddesk:'+body.token))).fetchone()
            if not row:raise HTTPException(400,'Invalid or expired token')
            c.execute('UPDATE workspaces SET owner_email_verified_at=now(),verified_owner_email=%s WHERE id=%s',(email,wid))
        return {'verified':True}
    @router.get('/pages')
    def pages(w=Depends(auth)):
        with db() as c:return c.execute('SELECT id,slug,draft,published_at,active FROM pages WHERE workspace_id=%s ORDER BY slug LIMIT 100',(w['id'],)).fetchall()
    @router.get('/pages/{pid}/notifications')
    def get_settings(pid:UUID,w=Depends(auth)):
        require_enabled()
        with db() as c:
            own(c,w['id'],pid)
            p=c.execute('SELECT owner_alert_enabled,customer_reply_enabled,reply_subject,reply_body FROM leaddesk_page_notifications WHERE workspace_id=%s AND page_id=%s',(w['id'],pid)).fetchone()
        return {'configured':p is not None,'owner_verified':verified(w),'settings':p or Settings().model_dump()}
    @router.put('/pages/{pid}/notifications')
    def put_settings(pid:UUID,body:Settings,w=Depends(auth)):
        require_enabled()
        with db() as c:
            current=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(w['id'],)).fetchone();require_verified(current)
            own(c,w['id'],pid,True)
            c.execute('INSERT INTO leaddesk_page_notifications(page_id,workspace_id,owner_alert_enabled,customer_reply_enabled,reply_subject,reply_body) VALUES(%s,%s,%s,%s,%s,%s) ON CONFLICT(page_id) DO UPDATE SET owner_alert_enabled=excluded.owner_alert_enabled,customer_reply_enabled=excluded.customer_reply_enabled,reply_subject=excluded.reply_subject,reply_body=excluded.reply_body,updated_at=now()',(pid,w['id'],body.owner_alert_enabled,body.customer_reply_enabled,body.reply_subject,body.reply_body))
        return {'saved':True}
    @router.get('/pages/{pid}/webhooks')
    def hooks(pid:UUID,w=Depends(auth)):
        require_enabled()
        with db() as c:
            own(c,w['id'],pid)
            return c.execute('SELECT id,url,active FROM webhooks WHERE workspace_id=%s AND page_id=%s',(w['id'],pid)).fetchall()
    @router.post('/pages/{pid}/webhooks',status_code=201)
    def create_hook(pid:UUID,body:Hook,w=Depends(auth)):
        require_enabled();url=allowed_url(body.url,'WEBHOOK_HOSTS');key=secrets.token_urlsafe(32)
        with db() as c:
            current=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(w['id'],)).fetchone();require_verified(current);ensure_billing(current)
            own(c,w['id'],pid,True)
            if c.execute('SELECT count(*) AS n FROM webhooks WHERE workspace_id=%s AND page_id=%s AND active',(w['id'],pid)).fetchone()['n']>=3:raise HTTPException(409,'Page webhook limit reached')
            r=c.execute('INSERT INTO webhooks(workspace_id,page_id,url,secret) VALUES(%s,%s,%s,%s) RETURNING id',(w['id'],pid,url,key)).fetchone()
        return {'id':r['id'],'signing_secret':key}
    @router.delete('/pages/{pid}/webhooks/{hid}')
    def remove_hook(pid:UUID,hid:UUID,w=Depends(auth)):
        require_enabled()
        with db() as c:
            own(c,w['id'],pid)
            if not c.execute('UPDATE webhooks SET active=false WHERE workspace_id=%s AND page_id=%s AND id=%s RETURNING id',(w['id'],pid,hid)).fetchone():raise HTTPException(404,'Webhook not found')
        return {'disabled':True}
    @router.get('/deliveries')
    def deliveries(w=Depends(auth)):
        with db() as c:return c.execute("SELECT j.id,j.kind,j.state,j.attempts,j.error,j.created_at,d.provider,d.accepted_at FROM jobs j LEFT JOIN notification_deliveries d ON d.job_id=j.id WHERE j.workspace_id=%s AND j.kind IN ('owner_email','reply_email','owner_sms','reply_sms','webhook','render_email','render_webhook','marketing_email','marketing_sms') ORDER BY j.created_at DESC LIMIT 100",(w['id'],)).fetchall()
    return router
