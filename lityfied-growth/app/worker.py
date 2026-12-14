import time, json, hmac, hashlib, logging
import httpx
from psycopg.types.json import Jsonb
from app.core import db, env, flag, digest, enqueue, allowed_url
from app.campaign import generate
from app.billing import active, reverse_debit
from app.queue_signal import wait
from app.communications import mail, sms, dispatch_hook, safe_retry

logging.basicConfig(level=logging.INFO,format='%(asctime)s %(levelname)s %(message)s')
# Non-idempotent SMS and AI are never blindly retried after an ambiguous outcome.
COLOCATED_KINDS=frozenset(('webhook','render_webhook','owner_email','reply_email','render_email'))
KINDS=('owner_email','reply_email','marketing_email','webhook','owner_sms','reply_sms','marketing_sms','ai','render_email','render_webhook','social_publish')


def authorized_scope(approved_kinds):
    kinds=tuple(approved_kinds)
    if not kinds or len(kinds)!=len(set(kinds)) or not set(kinds)<=COLOCATED_KINDS:
        raise ValueError('Unapproved co-located automation kind')
    return kinds


def claim(approved_kinds=None):
    kinds=KINDS if approved_kinds is None else authorized_scope(approved_kinds)
    with db() as c:
        if approved_kinds is not None:
            # Ambiguous deliveries are not replayed; previously claimed jobs
            # are not touched by this lane. Reconcile them separately.
            return c.execute('''WITH j AS (
                SELECT id FROM jobs
                WHERE state='queued' AND attempts=0 AND run_at<=now() AND kind=ANY(%s)
                  AND NOT EXISTS (SELECT 1 FROM notification_deliveries d WHERE d.job_id=jobs.id)
                ORDER BY run_at FOR UPDATE SKIP LOCKED LIMIT 1)
                UPDATE jobs SET state='running',attempts=1,lease_until=now()+interval '3 minutes'
                FROM j WHERE jobs.id=j.id RETURNING jobs.*''',(list(kinds),)).fetchone()
        c.execute("""UPDATE jobs j SET state=CASE WHEN j.attempts<5 AND (j.kind IN ('webhook','render_webhook') OR (j.kind IN ('owner_email','reply_email','marketing_email','render_email') AND j.created_at>now()-interval '23 hours' AND NOT EXISTS (SELECT 1 FROM notification_deliveries d WHERE d.job_id=j.id AND d.provider<>'resend' AND d.accepted_at IS NULL))) THEN 'queued' ELSE 'uncertain' END,lease_until=NULL,error='lease expired' WHERE j.state='running' AND j.lease_until<now() AND j.kind=ANY(%s)""",(list(KINDS),))
        c.execute("UPDATE campaigns SET state='draft' FROM jobs WHERE jobs.kind='ai' AND jobs.state='uncertain' AND campaigns.id::text=jobs.payload->>'campaign_id' AND campaigns.workspace_id=jobs.workspace_id AND campaigns.state='ai_pending'")
        return c.execute('''WITH j AS (SELECT id FROM jobs WHERE state='queued' AND run_at<=now() AND kind=ANY(%s) ORDER BY run_at FOR UPDATE SKIP LOCKED LIMIT 1)
        UPDATE jobs SET state='running',attempts=attempts+1,lease_until=now()+interval '3 minutes' FROM j WHERE jobs.id=j.id RETURNING jobs.*''',(list(KINDS),)).fetchone()


def finish(j,state,error=None):
    with db() as c:
        c.execute('''UPDATE jobs SET state=%s,error=%s,lease_until=NULL,run_at=now()+%s*interval '1 second' WHERE id=%s AND state='running' AND attempts=%s''',(state,error,min(1800,2**j['attempts']*10),j['id'],j['attempts']))
        if j['kind']=='ai' and state in ('dead','uncertain'):
            c.execute("UPDATE campaigns SET state='draft' WHERE workspace_id=%s AND id=%s AND state='ai_pending'",(j['workspace_id'],j['payload']['campaign_id']))


def execute(j, approved_kinds=None):
    if approved_kinds is not None and j['kind'] not in authorized_scope(approved_kinds):
        raise ValueError('Unapproved co-located automation dispatch')
    p=j['payload']; wid=j['workspace_id']; kind=j['kind']
    with db() as c:
        w=c.execute('SELECT * FROM workspaces WHERE id=%s',(wid,)).fetchone()
        lead=c.execute('SELECT * FROM leads WHERE workspace_id=%s AND id=%s',(wid,p['lead_id'])).fetchone() if 'lead_id' in p else None
    if kind=='social_publish':
        from app.social_publish import deliver
        return deliver(j)
    if kind=='ai':
        with db() as c: campaign=c.execute("SELECT * FROM campaigns WHERE workspace_id=%s AND id=%s AND state='ai_pending'",(wid,p['campaign_id'])).fetchone()
        if not campaign: return
        if w['billing_hold']:
            with db() as c:
                reverse_debit(c,wid,'campaign:'+p['campaign_id'])
                c.execute("UPDATE campaigns SET state='draft' WHERE workspace_id=%s AND id=%s AND state='ai_pending'",(wid,p['campaign_id']))
            return
        content=generate(campaign['offer'])
        with db() as c:
            row=c.execute("UPDATE campaigns SET content=%s,source='ai',state='draft' WHERE workspace_id=%s AND id=%s AND state='ai_pending' RETURNING id",(Jsonb(content),wid,campaign['id'])).fetchone()
            if row:
                c.execute('INSERT INTO usage_events(workspace_id,campaign_id) VALUES(%s,%s) ON CONFLICT DO NOTHING',(wid,campaign['id']))
        return
    if kind in ('render_email','render_webhook'):
        from app.film_storage import completion_link
        with db() as c:
            film=c.execute("SELECT * FROM films WHERE workspace_id=%s AND id=%s AND state='complete'",(wid,p['film_id'])).fetchone()
        if not film: return
        if kind=='render_email':
            return mail(w['owner_email'],'Your Lityfied film is ready',f"Your film {film['title']} is ready. Download: {completion_link(film)}\nLink expires seven days after completion.",j)
        return dispatch_hook(j,'render.completed',{'film_id':str(film['id']),'title':film['title'],'state':'complete'})
    if not lead: return
    if p.get('leaddesk_phase1') and kind in ('owner_email','reply_email','owner_sms','reply_sms'):
        from app.leaddesk import verified
        if not flag('LEADDESK_PHASE1_ENABLED') or not verified(w) or p.get('verified_email')!=w.get('verified_owner_email'):raise RuntimeError('Owner verification changed or delivery disabled')
    if kind in ('owner_email','reply_email'):
        to=w['owner_email'] if kind=='owner_email' else lead['email']
        with db() as c:
            if c.execute("SELECT 1 FROM suppressions WHERE workspace_id=%s AND channel='email' AND destination=%s",(wid,to)).fetchone():return
        if kind=='owner_email':return mail(to,'New Lityfied inquiry','A new inquiry was captured. Open your dashboard to respond.',j)
        return mail(to,p.get('subject',f"Inquiry received by {w['name']}"),p.get('body',f"Thank you for contacting {w['name']}. Your inquiry has been received."),j)
    with db() as c:
        stopped=bool(lead['phone'] and c.execute('SELECT 1 FROM sms_stops WHERE phone=%s',(lead['phone'],)).fetchone())
        email_stopped=bool(c.execute("SELECT 1 FROM suppressions WHERE workspace_id=%s AND channel='email' AND destination=%s",(wid,lead['email'])).fetchone())
        owner_stopped=bool(w['owner_phone'] and c.execute('SELECT 1 FROM sms_stops WHERE phone=%s',(w['owner_phone'],)).fetchone())
    if kind=='owner_sms':
        if w['owner_sms_verified'] and w['owner_phone'] and not owner_stopped: return sms(w['owner_phone'],'New Lityfied inquiry. Check your dashboard.',j)
        return
    if kind=='reply_sms':
        if lead['sms_opt_in'] and lead['phone'] and not stopped: return sms(lead['phone'],f"{w['name']}: Your inquiry was received. Reply STOP to opt out.",j)
        return
    if kind=='webhook':
        return dispatch_hook(j,'lead.created',{k:str(lead[k]) if lead[k] is not None else None for k in ('id','page_id','name','email','phone','message','created_at')})
    if kind.startswith('marketing_'):
        if not flag('MARKETING_ENABLED') or not w['postal_address'] or lead['status'] in ('won','lost'): return
        if w['billing_hold'] or (flag('BILLING_REQUIRED') and not active(w)): return
        with db() as c: campaign=c.execute("SELECT content FROM campaigns WHERE workspace_id=%s AND id=%s AND state='approved'",(wid,p['campaign_id'])).fetchone()
        if not campaign: return
        step=campaign['content']['steps'][p['step']]
        if kind=='marketing_email' and lead['email_opt_in'] and not email_stopped:
            link=env('PUBLIC_BASE_URL').rstrip('/')+'/unsubscribe/'+str(lead['id'])+'/'+digest('unsubscribe:'+str(lead['id']))
            return mail(lead['email'],step['subject'],step['body']+'\n\n'+w['name']+' | '+w['postal_address']+'\nUnsubscribe: '+link,j)
        if kind=='marketing_sms' and lead['sms_opt_in'] and lead['phone'] and not stopped:
            return sms(lead['phone'],f"{w['name']}: {step['body']} Reply STOP to opt out.",j)
        return
    raise ValueError('Unknown job type')


def run(approved_kinds=None, *, stopping=None, progress=None):
    if approved_kinds is not None: approved_kinds=authorized_scope(approved_kinds)
    stopping=stopping or (lambda:False)
    while not stopping():
        try:
            j=claim(approved_kinds)
            if progress: progress('claim')
            if not j: wait('automation'); continue
            try:
                execute(j,approved_kinds); finish(j,'done')
                if progress: progress('completed')
            except Exception as exc:
                # Avoid PII, provider response bodies, tokens or URLs in logs.
                status=exc.response.status_code if isinstance(exc,httpx.HTTPStatusError) else None
                safe=approved_kinds is None and safe_retry(j)
                retry=safe and j['attempts']<5 and (status is None or status==429 or status>=500)
                state='queued' if retry else ('uncertain' if approved_kinds is not None or (not safe and (status is None or status>=500 or status in (408,429))) else 'dead')
                finish(j,state,type(exc).__name__+(f' HTTP {status}' if status else ''))
                logging.warning('Job %s %s %s',j['id'],j['kind'],state)
        except Exception: logging.error('Worker database/loop failure'); time.sleep(3)

if __name__=='__main__':
    from app.startup import migrate
    migrate()
    run()
