from fastapi import FastAPI, Depends, Header, HTTPException, Request, Response, Query
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from pydantic import ValidationError
from psycopg.types.json import Jsonb
from psycopg.errors import UniqueViolation
from uuid import UUID
import secrets, html, json, hmac, hashlib
from urllib.parse import urlsplit
from pathlib import Path
from app.core import db, digest, rate, enqueue, env, flag, allowed_url, ensure_billing
from app.models import Page, PageCreate, Lead, Offer, LeadUpdate, HookCreate
from app.campaign import fallback
from app import billing
from twilio.request_validator import RequestValidator

app=FastAPI(title='Lityfied SaaS v2',docs_url=None,redoc_url=None,openapi_url=None)
app.add_middleware(GZipMiddleware,minimum_size=500)
app.mount('/assets',StaticFiles(directory='web'),name='assets')
CONSENT='Email marketing and SMS marketing are optional. Message/data rates may apply; frequency varies. Reply STOP to opt out of SMS. Consent is not a condition of purchase.'

@app.middleware('http')
async def headers(request,call_next):
    # Limit known body lengths; reverse proxy must also cap chunked requests.
    try: size=int(request.headers.get('content-length','0'))
    except ValueError: return JSONResponse({'detail':'Invalid length'},400)
    limit=2100*1024 if request.url.path.startswith('/v1/unified/projects/') and request.url.path.endswith('/images') else (1280*1024 if request.url.path in ('/v1/films','/v1/films/preflight') else 128*1024)
    if request.url.path.startswith('/v1/unified/projects/') and request.url.path.endswith('/images') and request.method=='POST' and 'content-length' not in request.headers: return JSONResponse({'detail':'Content length required'},411)
    if request.url.path=='/v1/free-office/export' and request.method=='POST' and 'content-length' not in request.headers:return JSONResponse({'detail':'Content length required'},411)
    if request.url.path=='/webhooks/github' and request.method=='POST':
        if 'content-length' not in request.headers:return JSONResponse({'detail':'Content length required'},411)
        limit=2*1024*1024
    if request.url.path=='/v1/firefly/jobs' and request.method=='POST':
        if 'content-length' not in request.headers:return JSONResponse({'detail':'Content length required'},411)
        limit=2*1024*1024
    if request.url.path=='/v1/creator-cloud' and request.method=='POST':
        if 'content-length' not in request.headers:return JSONResponse({'detail':'Content length required'},411)
        limit=2*1024*1024
    if request.url.path=='/v1/manuscripts' and request.method=='POST':
        if 'content-length' not in request.headers:return JSONResponse({'detail':'Content length required'},411)
        limit=8*1024*1024
    if size<0 or size>limit: return JSONResponse({'detail':'Request too large'},413)
    r=await call_next(request)
    r.headers.setdefault('Cache-Control','no-store')
    if request.url.path=='/assets/page-v1.js' and r.status_code==200: r.headers['Cache-Control']='public, max-age=31536000, immutable'
    r.headers['X-Content-Type-Options']='nosniff'; r.headers['Referrer-Policy']='no-referrer'
    r.headers['X-Frame-Options']='DENY'
    r.headers['Content-Security-Policy']="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' "+' '.join('https://'+x.strip() for x in env('MEDIA_HOSTS').split(',') if x.strip())+"; media-src 'self' "+' '.join('https://'+x.strip() for x in env('MEDIA_HOSTS').split(',') if x.strip())+"; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
    return r


def workspace(authorization: str=Header(default=''), x_lityfied_identity: str=Header(default='')):
    if authorization.startswith('Bridge '):
        from app.identity import bridge_workspace
        return bridge_workspace(authorization, x_lityfied_identity)
    if not authorization.startswith('Bearer '): raise HTTPException(401,'Bearer token required')
    with db() as c:
        w=c.execute('SELECT w.* FROM workspaces w JOIN api_keys k ON k.workspace_id=w.id WHERE k.digest=%s AND k.revoked_at IS NULL',(digest(authorization[7:]),)).fetchone()
    if not w: raise HTTPException(401,'Invalid token')
    return w


def clean_page(p):
    data=p.model_dump(exclude={'slug'})
    for k in ('image','video'):
        if data['media'][k]: allowed_url(data['media'][k],'MEDIA_HOSTS')
    if p.privacy_url:
        u=urlsplit(p.privacy_url)
        if u.scheme!='https' or not u.hostname or u.username or u.password: raise HTTPException(422,'Invalid privacy policy URL')
    return data

@app.get('/healthz')
def health(): return {'status':'ok'}

@app.get('/readyz')
def ready():
    from app.queue_signal import connection
    from redis.exceptions import RedisError
    from psycopg import Error as DatabaseError
    from psycopg_pool import PoolTimeout
    try:
        with db() as c:
            c.execute('SELECT paid_until FROM workspaces LIMIT 1')
            c.execute('SELECT 1 FROM billing_inbox LIMIT 1')
            c.execute('SELECT 1 FROM growth_identities LIMIT 1')
            c.execute('SELECT 1 FROM cinema_credit_ledger LIMIT 1')
            c.execute('SELECT duration_seconds, engine, story_bible FROM films LIMIT 1')
            c.execute('SELECT 1 FROM clip_accounts LIMIT 1')
            c.execute('SELECT 1 FROM clip_sessions LIMIT 1')
            c.execute('SELECT 1 FROM creative_jobs LIMIT 1')
            c.execute('SELECT 1 FROM creative_gallery LIMIT 1')
            c.execute('SELECT 1 FROM film_director_commands LIMIT 1')
            c.execute('SELECT director_paused,director_revision FROM films LIMIT 1')
            c.execute('SELECT director_snapshot FROM film_shots LIMIT 1')
            c.execute('SELECT project_id,project_context FROM unified_jobs LIMIT 1')
            c.execute('SELECT 1 FROM unified_projects LIMIT 1')
            c.execute('SELECT 1 FROM unified_project_images LIMIT 1')
            c.execute('SELECT 1 FROM unified_voice_profiles LIMIT 1')
            c.execute('SELECT 1 FROM omni_runs LIMIT 1')
            c.execute('SELECT omni_run_id,depends_on FROM unified_jobs LIMIT 1')
            c.execute('SELECT 1 FROM cinema_manuscripts LIMIT 1')
            c.execute('SELECT 1 FROM cinema_manuscript_chunks LIMIT 1')
            c.execute('SELECT 1 FROM admin_live_verifications LIMIT 1')
            c.execute('SELECT 1 FROM firefly_jobs LIMIT 1')
            c.execute('SELECT 1 FROM firefly_inputs LIMIT 1')
            c.execute('SELECT 1 FROM github_push_deliveries LIMIT 1')
            c.execute('SELECT 1 FROM pilot_images LIMIT 1')
            c.execute('SELECT 1 FROM native_assets LIMIT 1')
            c.execute('SELECT 1 FROM advanced_media_jobs LIMIT 1')
            c.execute('SELECT project,deleted_at FROM creator_projects LIMIT 1')
            if flag('LEADDESK_PHASE1_ENABLED'):
                c.execute('SELECT owner_email_verified_at,verified_owner_email FROM workspaces LIMIT 1')
                c.execute('SELECT page_id FROM webhooks LIMIT 1')
                c.execute('SELECT 1 FROM leaddesk_email_verifications LIMIT 1')
                c.execute('SELECT 1 FROM leaddesk_page_notifications LIMIT 1')
        r = connection()
        if not r:
            raise HTTPException(503, 'Redis not configured')
        try:
            if not r.ping():
                raise HTTPException(503, 'Redis unavailable')
        finally:
            r.close()
    except (RedisError, DatabaseError, PoolTimeout):
        raise HTTPException(503, 'Datastore unavailable') from None
    return {'status':'ready'}

@app.post('/v1/pages',status_code=201)
def create_page(p: PageCreate,w=Depends(workspace)):
    ensure_billing(w); data=clean_page(p)
    try:
        with db() as c: row=c.execute('INSERT INTO pages(workspace_id,slug,draft) VALUES(%s,%s,%s) RETURNING id,slug',(w['id'],p.slug,Jsonb(data))).fetchone()
    except UniqueViolation: raise HTTPException(409,'Slug already taken')
    return row

@app.put('/v1/pages/{pid}')
def update_page(pid:UUID,p:Page,w=Depends(workspace)):
    ensure_billing(w); data=clean_page(p)
    with db() as c:
        if not c.execute('UPDATE pages SET draft=%s WHERE id=%s AND workspace_id=%s RETURNING id',(Jsonb(data),pid,w['id'])).fetchone(): raise HTTPException(404,'Page not found')
    return {'saved':True}

@app.post('/v1/pages/{pid}/publish')
def publish(pid:UUID,w=Depends(workspace)):
    ensure_billing(w)
    with db() as c:
        row=c.execute('SELECT * FROM pages WHERE id=%s AND workspace_id=%s FOR UPDATE',(pid,w['id'])).fetchone()
        if not row: raise HTTPException(404,'Page not found')
        if not row['draft'].get('privacy_url'): raise HTTPException(422,'Privacy policy required before publishing')
        c.execute('UPDATE pages SET published=draft,published_at=now(),active=true WHERE id=%s',(pid,))
    return {'url':env('PUBLIC_BASE_URL').rstrip('/')+'/p/'+row['slug'],'cache_ttl_seconds':60}

@app.post('/v1/pages/{pid}/unpublish')
def unpublish(pid:UUID,w=Depends(workspace)):
    with db() as c:
        if not c.execute('UPDATE pages SET active=false WHERE id=%s AND workspace_id=%s RETURNING id',(pid,w['id'])).fetchone(): raise HTTPException(404,'Page not found')
    return {'unpublished':True,'cache_ttl_seconds':60}

@app.get('/p/{slug}',response_class=HTMLResponse)
def public_page(slug:str):
    from app.render import render_page
    with db() as c: row=c.execute('SELECT published FROM pages WHERE slug=%s AND active AND published IS NOT NULL',(slug,)).fetchone()
    if not row: raise HTTPException(404,'Page not found')
    return HTMLResponse(render_page(slug,row['published'],CONSENT),headers={'Cache-Control':'public, max-age=0, s-maxage=60, must-revalidate','X-Robots-Tag':'index, follow'})

@app.post('/v1/public/{slug}/leads',status_code=202)
def capture(slug:str,lead:Lead,request:Request):
    if lead.website: return {'accepted':True}
    if lead.sms_opt_in and not lead.phone: raise HTTPException(422,'Phone required for SMS opt-in')
    # Trust only ASGI peer or explicitly configured trusted proxy handling at Uvicorn.
    peer=request.client.host if request.client else 'unknown'
    with db() as c:
        allowed=rate(c,'lead:'+digest(peer,'IP_HASH_KEY'),int(env('LEAD_PEER_LIMIT','20'))) and rate(c,'page:'+slug[:63],300)
    if not allowed: raise HTTPException(429,'Try again later')
    with db() as c:
        p=c.execute('SELECT * FROM pages WHERE slug=%s AND active AND published IS NOT NULL',(slug,)).fetchone()
        if not p: raise HTTPException(404,'Page not found')
        w=p['workspace_id']; row=c.execute('''INSERT INTO leads(workspace_id,page_id,request_id,name,email,phone,message,email_opt_in,sms_opt_in,consent_text)
          VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(page_id,request_id) DO NOTHING RETURNING id''',
          (w,p['id'],lead.request_id,lead.name.strip(),str(lead.email).lower(),lead.phone or None,lead.message,lead.email_opt_in,lead.sms_opt_in,CONSENT+' Business: '+p['published']['business']+' Privacy: '+p['published']['privacy_url'])).fetchone()
        if row:
            lid=str(row['id']); payload={'lead_id':lid}
            if flag('LEADDESK_PHASE1_ENABLED'):
                from app.leaddesk import queue_lead
                queue_lead(c,w,p['id'],lid)
            else:
                for kind in ('owner_email','reply_email','owner_sms','reply_sms'): enqueue(c,w,kind,payload,lid+':'+kind)
                for hook in c.execute('SELECT id FROM webhooks WHERE workspace_id=%s AND active',(w,)).fetchall():
                    hid=str(hook['id']); enqueue(c,w,'webhook',dict(payload,hook_id=hid),lid+':hook:'+hid)
            if p['followup_campaign_id']:
                from app.communications import enroll_approved
                enroll_approved(c,w,p['followup_campaign_id'],row['id'])
    return {'accepted':True}

@app.get('/v1/leads')
def leads(limit:int=Query(50,ge=1,le=100),offset:int=Query(0,ge=0,le=10000),w=Depends(workspace)):
    with db() as c: return c.execute('SELECT id,page_id,name,email,phone,message,status,value_cents,created_at FROM leads WHERE workspace_id=%s ORDER BY created_at DESC,id DESC LIMIT %s OFFSET %s',(w['id'],limit,offset)).fetchall()

@app.patch('/v1/leads/{lid}')
def update_lead(lid:UUID,body:LeadUpdate,w=Depends(workspace)):
    with db() as c:
        if not c.execute('UPDATE leads SET status=%s,value_cents=%s WHERE workspace_id=%s AND id=%s RETURNING id',(body.status,body.value_cents,w['id'],lid)).fetchone(): raise HTTPException(404,'Lead not found')
    return {'saved':True}

@app.get('/v1/analytics')
def analytics(w=Depends(workspace)):
    with db() as c: return c.execute("SELECT count(*) AS leads,count(*) FILTER(WHERE status='won') AS won,coalesce(sum(value_cents) FILTER(WHERE status='won'),0) AS attributed_revenue_cents FROM leads WHERE workspace_id=%s",(w['id'],)).fetchone()

@app.post('/v1/webhooks',status_code=201)
def create_hook(body:HookCreate,w=Depends(workspace)):
    ensure_billing(w); url=allowed_url(body.url,'WEBHOOK_HOSTS'); key=secrets.token_urlsafe(32)
    with db() as c: row=c.execute('INSERT INTO webhooks(workspace_id,url,secret) VALUES(%s,%s,%s) RETURNING id',(w['id'],url,key)).fetchone()
    return {'id':row['id'],'secret':key}

@app.delete('/v1/webhooks/{hid}')
def disable_hook(hid:UUID,w=Depends(workspace)):
    with db() as c: c.execute('UPDATE webhooks SET active=false WHERE id=%s AND workspace_id=%s',(hid,w['id']))
    return {'disabled':True}

@app.post('/v1/campaigns',status_code=201)
def campaign(body:Offer,w=Depends(workspace)):
    offer=body.model_dump(); content=fallback(offer)
    use_ai=body.ai and bool(env('OPENAI_API_KEY') and env('OPENAI_MODEL'))
    if not use_ai: ensure_billing(w)
    with db() as c: allowed=rate(c,'campaign:'+str(w['id']),20,3600)
    if not allowed: raise HTTPException(429,'Campaign generation limit reached')
    with db() as c:
        row=c.execute('INSERT INTO campaigns(workspace_id,offer,content,state) VALUES(%s,%s,%s,%s) RETURNING id',(w['id'],Jsonb(offer),Jsonb(content),'ai_pending' if use_ai else 'draft')).fetchone()
        cid=str(row['id'])
        if use_ai:
            billing.debit(c,w['id'],'campaign:'+cid,1)
            enqueue(c,w['id'],'ai',{'campaign_id':cid},cid+':ai')
    return {'id':cid,'content':content,'state':'ai_pending' if use_ai else 'draft','source':'template'}

@app.get('/v1/campaigns/{cid}')
def get_campaign(cid:UUID,w=Depends(workspace)):
    with db() as c: row=c.execute('SELECT * FROM campaigns WHERE id=%s AND workspace_id=%s',(cid,w['id'])).fetchone()
    if not row: raise HTTPException(404,'Campaign not found')
    return row

@app.post('/v1/campaigns/{cid}/approve')
def approve(cid:UUID,w=Depends(workspace)):
    ensure_billing(w)
    with db() as c:
        if not c.execute("UPDATE campaigns SET state='approved' WHERE id=%s AND workspace_id=%s AND state IN ('draft','approved') RETURNING id",(cid,w['id'])).fetchone(): raise HTTPException(409,'Campaign not ready or not found')
    return {'approved':True}

@app.post('/v1/campaigns/{cid}/enroll/{lid}')
def enroll(cid:UUID,lid:UUID,w=Depends(workspace)):
    ensure_billing(w)
    if not flag('MARKETING_ENABLED') or not w['postal_address']: raise HTTPException(409,'Marketing disabled or sender address missing')
    with db() as c:
        campaign=c.execute("SELECT * FROM campaigns WHERE id=%s AND workspace_id=%s AND state='approved'",(cid,w['id'])).fetchone()
        lead=c.execute('SELECT * FROM leads WHERE id=%s AND workspace_id=%s',(lid,w['id'])).fetchone()
        if not campaign or not lead: raise HTTPException(404,'Approved campaign or lead not found')
        if not (lead['email_opt_in'] or lead['sms_opt_in']): raise HTTPException(409,'No marketing consent')
        if c.execute('INSERT INTO enrollments VALUES(%s,%s,%s,now()) ON CONFLICT DO NOTHING RETURNING lead_id',(w['id'],cid,lid)).fetchone():
            for i,s in enumerate(campaign['content']['steps']):
                if lead['email_opt_in' if s['channel']=='email' else 'sms_opt_in']:
                    enqueue(c,w['id'],'marketing_'+s['channel'],{'lead_id':str(lid),'campaign_id':str(cid),'step':i},f'{cid}:{lid}:{i}',s['delay_hours']*3600)
    return {'enrolled':True}

@app.get('/v1/jobs')
def jobs(w=Depends(workspace)):
    with db() as c: return c.execute('SELECT id,kind,state,attempts,run_at,error FROM jobs WHERE workspace_id=%s ORDER BY created_at DESC LIMIT 100',(w['id'],)).fetchall()

@app.post('/v1/billing/checkout')
def checkout(request_id:UUID,sku:str='monthly',w=Depends(workspace)): return billing.checkout(w,request_id,sku)

@app.get('/v1/billing/status')
def billing_status(w=Depends(workspace)): return billing.status(w)

@app.get('/v1/billing/orders')
def billing_orders(w=Depends(workspace)):
    with db() as c: return c.execute('SELECT id,sku,state,session_id,created_at FROM billing_orders WHERE workspace_id=%s ORDER BY created_at DESC LIMIT 100',(w['id'],)).fetchall()

@app.post('/v1/billing/orders/{request_id}/expire')
def expire_checkout(request_id:UUID,w=Depends(workspace)): return billing.expire_order(w,request_id)

@app.post('/v1/billing/portal')
def portal(w=Depends(workspace)): return {'url':billing.portal(w)}

@app.get('/billing/return',response_class=HTMLResponse)
def billing_return(): return '<h1>Return to your Lityfied dashboard.</h1><p>Billing status updates after Stripe confirmation.</p>'

@app.post('/webhooks/stripe')
@app.post('/v1/webhooks/stripe')
async def stripe_webhook(request:Request,stripe_signature:str=Header(default='')):
    from starlette.concurrency import run_in_threadpool
    await run_in_threadpool(billing.webhook,await request.body(),stripe_signature)
    return {'received':True}

@app.post('/v1/webhooks/twilio')
async def twilio_webhook(request:Request,x_twilio_signature:str=Header(default='')):
    form=dict(await request.form()); url=env('PUBLIC_BASE_URL').rstrip('/')+'/v1/webhooks/twilio'
    if not env('TWILIO_AUTH_TOKEN') or not RequestValidator(env('TWILIO_AUTH_TOKEN')).validate(url,form,x_twilio_signature): raise HTTPException(403,'Invalid signature')
    if str(form.get('OptOutType','')).upper()=='STOP' or str(form.get('Body','')).strip().upper() in {'STOP','STOPALL','UNSUBSCRIBE','CANCEL','END','QUIT','REVOKE','OPTOUT'}:
        from starlette.concurrency import run_in_threadpool
        def stop():
            with db() as c: c.execute('INSERT INTO sms_stops(phone) VALUES(%s) ON CONFLICT DO NOTHING',(form.get('From',''),))
        await run_in_threadpool(stop)
    return Response('<Response/>',media_type='application/xml')

@app.get('/unsubscribe/{lid}/{token}',response_class=HTMLResponse)
def unsub_confirm(lid:UUID,token:str):
    if not hmac.compare_digest(token,digest('unsubscribe:'+str(lid))): raise HTTPException(404,'Invalid link')
    return f'<h1>Unsubscribe from marketing email</h1><form method="post" action="/unsubscribe/{lid}/{token}"><button>Confirm unsubscribe</button></form>'

@app.post('/unsubscribe/{lid}/{token}',response_class=HTMLResponse)
def unsubscribe(lid:UUID,token:str):
    if not hmac.compare_digest(token,digest('unsubscribe:'+str(lid))): raise HTTPException(404,'Invalid link')
    with db() as c:
        lead=c.execute('SELECT workspace_id,email FROM leads WHERE id=%s',(lid,)).fetchone()
        if not lead:raise HTTPException(404,'Invalid link')
        if lead: c.execute("INSERT INTO suppressions(workspace_id,channel,destination) VALUES(%s,'email',%s) ON CONFLICT DO NOTHING",(lead['workspace_id'],lead['email']))
    return '<h1>Marketing email unsubscribed.</h1>'

@app.put('/v1/pages/{pid}/followup')
def page_followup(pid:UUID,campaign_id:UUID|None=None,w=Depends(workspace)):
    ensure_billing(w)
    with db() as c:
        if campaign_id and not c.execute("SELECT 1 FROM campaigns WHERE id=%s AND workspace_id=%s AND state='approved'",(campaign_id,w['id'])).fetchone():
            raise HTTPException(404,'Approved campaign not found')
        if not c.execute('UPDATE pages SET followup_campaign_id=%s WHERE id=%s AND workspace_id=%s RETURNING id',(campaign_id,pid,w['id'])).fetchone():
            raise HTTPException(404,'Page not found')
    return {'campaign_id':campaign_id}

from app.films import FilmRequest,create as create_film,price as film_price,public as public_film,preflight as film_preflight

@app.get('/v1/films/quote')
def quote_film(seconds:int,w=Depends(workspace)):
    from app.cinema_economics import quote
    return quote(seconds)

@app.post('/v1/films/preflight')
def preflight_film(body:FilmRequest,w=Depends(workspace)):
    with db() as c:
        if not rate(c,'preflight:'+str(w['id']),10): raise HTTPException(429,'Preflight limit reached')
    return film_preflight(body)

@app.get('/v1/films/{fid}/storyboard')
def film_storyboard(fid:UUID,w=Depends(workspace)):
    with db() as c:
        f=c.execute('SELECT story_bible FROM films WHERE id=%s AND workspace_id=%s',(fid,w['id'])).fetchone()
        if not f: raise HTTPException(404,'Film not found')
        shots=c.execute('SELECT ordinal,scene_no,scene_heading,duration_seconds,cast_names,location_names,stage,plan FROM film_shots WHERE film_id=%s ORDER BY ordinal',(fid,)).fetchall()
    return {'story_bible':f['story_bible'],'shots':shots}

@app.post('/v1/films',status_code=202)
def submit_film(body:FilmRequest,w=Depends(workspace)):
    return create_film(w,body)

@app.get('/v1/films/{fid}')
def film_status(fid:UUID,w=Depends(workspace)):
    with db() as c:
        f=c.execute('SELECT * FROM films WHERE id=%s AND workspace_id=%s',(fid,w['id'])).fetchone()
        if not f:raise HTTPException(404,'Film not found')
        done=c.execute("SELECT count(*) AS n FROM film_shots WHERE film_id=%s AND stage='done'",(fid,)).fetchone()['n']
    return dict(public_film(f),completed_shots=done)

@app.get('/v1/films/{fid}/download')
def download_film(fid:UUID,w=Depends(workspace)):
    from app.film_storage import signed
    with db() as c:
        f=c.execute("SELECT output_key FROM films WHERE id=%s AND workspace_id=%s AND state='complete'",(fid,w['id'])).fetchone()
    if not f:raise HTTPException(404,'Completed film not found')
    from app.film_storage import delivery_url
    return {'url':delivery_url(f['output_key']),'expires_seconds':None if flag('S3_PUBLIC_MEDIA_ENABLED') and env('S3_PUBLIC_BASE_URL') else 900}

@app.get('/film-download/{fid}')
def email_download(fid:UUID,expires:int,token:str):
    from app.film_storage import valid_link,signed
    if not valid_link(fid,expires,token):raise HTTPException(404,'Invalid or expired download link')
    with db() as c: f=c.execute("SELECT output_key FROM films WHERE id=%s AND state='complete'",(fid,)).fetchone()
    if not f:raise HTTPException(404,'Film not found')
    return RedirectResponse(signed(f['output_key']),status_code=303)

from app.clip import router as clip_router
app.include_router(clip_router)

from app.creative import router as creative_router
app.include_router(creative_router)

from app.director import router as director_router
app.include_router(director_router)

from app.unified import router as unified_router
app.include_router(unified_router)

from app.advanced_media import router as advanced_media_router
app.include_router(advanced_media_router)
from app.launch_admin import router as launch_admin_router
app.include_router(launch_admin_router)
from app.core_preview import router as core_preview_router
app.include_router(core_preview_router)

from app.projects import router as projects_router
app.include_router(projects_router)

from app.voice_profiles import router as voice_router
app.include_router(voice_router)

from app.omni import router as omni_router
app.include_router(omni_router)

@app.get('/omni',response_class=HTMLResponse)
def omni_page():return Path('web/omni.html').read_text()

from app.manuscripts import router as manuscripts_router
app.include_router(manuscripts_router)

@app.get('/manuscripts',response_class=HTMLResponse)
def manuscript_page():return Path('web/manuscripts.html').read_text()

from app.free_office import router as free_office_router
app.include_router(free_office_router)

from app.leaddesk import build_router as leaddesk_router
from app.clip import session as clip_session,require_origin as clip_origin

def leaddesk_auth(request:Request,authorization:str=Header(default=''),x_lityfied_identity:str=Header(default='')):
    if authorization:return workspace(authorization,x_lityfied_identity)
    if request.method not in ('GET','HEAD'):clip_origin(request)
    return clip_session(request)

app.include_router(leaddesk_router(leaddesk_auth))

@app.get('/health')
def full_health():
    # Infrastructure probe, not an expensive generation request or a claim of authenticated provider access.
    from app.release_readiness import configured
    ready()
    return {'database':'ready','redis':'ready','provider_configuration':configured(),'external_provider_authentication':'not tested by health endpoint'}

@app.get('/leaddesk',response_class=HTMLResponse)
def leaddesk_page():return Path('web/leaddesk.html').read_text()

from app.creator_cloud import router as creator_cloud_router
app.include_router(creator_cloud_router)

from app.live_verify import router as live_verify_router
app.include_router(live_verify_router)

from app.firefly import router as firefly_router
app.include_router(firefly_router)

from app.github_sync import router as github_sync_router
app.include_router(github_sync_router)

from app.social_publish import router as social_router
app.include_router(social_router)

from app.intake_reviewer import router as intake_reviewer_router
app.include_router(intake_reviewer_router)

from app.passport_shelf import router as passport_shelf_router
app.include_router(passport_shelf_router)
