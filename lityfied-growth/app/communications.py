"""Provider adapters and transaction-safe automation scheduling."""
import hashlib, hmac, json, time
import httpx
from psycopg.types.json import Jsonb
from app.core import db, env, flag, enqueue, allowed_url

EMAIL_KINDS={'owner_email','reply_email','marketing_email','render_email'}

def email_provider():
    p=env('EMAIL_PROVIDER','resend').lower()
    if p not in ('resend','sendgrid'): raise ValueError('Unsupported EMAIL_PROVIDER')
    return p

def freeze(j,provider,payload):
    with db() as c:
        c.execute('INSERT INTO notification_deliveries(job_id,provider,payload) VALUES(%s,%s,%s) ON CONFLICT DO NOTHING',(j['id'],provider,Jsonb(payload)))
        return c.execute('SELECT * FROM notification_deliveries WHERE job_id=%s',(j['id'],)).fetchone()

def accepted(j,provider_id):
    with db() as c:
        c.execute('UPDATE notification_deliveries SET provider_id=%s,accepted_at=now() WHERE job_id=%s',(provider_id,j['id']))

def safe_retry(j):
    if j['kind'] in ('webhook','render_webhook'): return True
    if j['kind'] not in EMAIL_KINDS: return False
    with db() as c:
        row=c.execute('SELECT provider,accepted_at FROM notification_deliveries WHERE job_id=%s',(j['id'],)).fetchone()
    return ((not row or row['provider']=='resend' or row['accepted_at'] is not None)
            and time.time()-j['created_at'].timestamp()<23*3600)

def mail(to,subject,body,j):
    provider=email_provider()
    d=freeze(j,provider,{'to':to,'subject':subject,'text':body,'from':env('MAIL_FROM')})
    if d['accepted_at']: return
    p=d['payload']; provider=d['provider']
    key=env('RESEND_API_KEY' if provider=='resend' else 'SENDGRID_API_KEY')
    if not key or not p['from']: raise RuntimeError('Email configuration missing')
    with httpx.Client(timeout=20,trust_env=False,follow_redirects=False) as client:
        if provider=='resend':
            r=client.post('https://api.resend.com/emails',headers={'Authorization':'Bearer '+key,'Idempotency-Key':str(j['id'])},json={**p,'to':[p['to']]})
            r.raise_for_status(); pid=r.json()['id']
        else:
            r=client.post('https://api.sendgrid.com/v3/mail/send',headers={'Authorization':'Bearer '+key},json={'personalizations':[{'to':[{'email':p['to']}]}],'from':{'email':p['from']},'subject':p['subject'],'content':[{'type':'text/plain','value':p['text']}]})
            r.raise_for_status(); pid=r.headers.get('X-Message-Id','accepted')
    accepted(j,pid)

def sms(to,body,j):
    if not flag('SMS_ENABLED'): return
    d=freeze(j,'twilio',{'To':to,'Body':body,'From':env('TWILIO_FROM')})
    if d['accepted_at']: return
    sid,token=env('TWILIO_ACCOUNT_SID'),env('TWILIO_AUTH_TOKEN')
    if not sid or not token or not d['payload']['From']: raise RuntimeError('SMS configuration missing')
    with httpx.Client(timeout=20,trust_env=False,follow_redirects=False) as client:
        r=client.post(f'https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json',auth=(sid,token),data=d['payload']);r.raise_for_status()
    accepted(j,r.json()['sid'])

def dispatch_hook(j,event,data):
    with db() as c:
        hook=c.execute('SELECT * FROM webhooks WHERE id=%s AND workspace_id=%s AND active',(j['payload']['hook_id'],j['workspace_id'])).fetchone()
    if not hook: return
    if hook.get('page_id') is not None:
        if not flag('LEADDESK_PHASE1_ENABLED') or event!='lead.created' or str(hook['page_id'])!=str(data.get('page_id')):return
    url=allowed_url(hook['url'],'WEBHOOK_HOSTS')
    timestamp=str(int(time.time()))
    body=json.dumps({'id':str(j['id']),'type':event,'data':data},separators=(',',':'),sort_keys=True,default=str).encode()
    sig=hmac.new(hook['secret'].encode(),timestamp.encode()+b'.'+body,hashlib.sha256).hexdigest()
    with httpx.Client(timeout=15,trust_env=False,follow_redirects=False) as client:
        r=client.post(url,content=body,headers={'Content-Type':'application/json','X-Lityfied-Event':str(j['id']),'X-Lityfied-Timestamp':timestamp,'X-Lityfied-Signature':sig})
        r.raise_for_status()

def enroll_approved(c,wid,cid,lid):
    from app.billing import active
    w=c.execute('SELECT * FROM workspaces WHERE id=%s',(wid,)).fetchone()
    if not flag('MARKETING_ENABLED') or not w['postal_address'] or w['billing_hold'] or (flag('BILLING_REQUIRED') and not active(w)): return False
    campaign=c.execute("SELECT * FROM campaigns WHERE workspace_id=%s AND id=%s AND state='approved'",(wid,cid)).fetchone()
    lead=c.execute('SELECT * FROM leads WHERE workspace_id=%s AND id=%s',(wid,lid)).fetchone()
    if not campaign or not lead or not (lead['email_opt_in'] or lead['sms_opt_in']): return False
    if c.execute('INSERT INTO enrollments VALUES(%s,%s,%s,now()) ON CONFLICT DO NOTHING RETURNING lead_id',(wid,cid,lid)).fetchone():
        for i,s in enumerate(campaign['content']['steps']):
            if lead['email_opt_in' if s['channel']=='email' else 'sms_opt_in']:
                enqueue(c,wid,'marketing_'+s['channel'],{'lead_id':str(lid),'campaign_id':str(cid),'step':i},f'{cid}:{lid}:{i}',s['delay_hours']*3600)
    return True
