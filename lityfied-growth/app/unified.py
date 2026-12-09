"""One authenticated workspace: quote, reserve, queue, inspect and download."""
from uuid import UUID,uuid4
from pathlib import Path
from pydantic import BaseModel,Field
from fastapi import APIRouter,Depends,HTTPException,Request
from fastapi.responses import HTMLResponse,Response
from psycopg.types.json import Jsonb
from app.core import db,env,flag,rate
from app.clip import session,require_origin
from app import billing,prepayment,pilot_images,native_audio,native_assets
from app.billing import debit,balance
from app.queue_signal import wake
from app.unified_contract import Brief,units,keys
from app.film_storage import signed,delivery_url
from app.projects import own
from app.project_contract import context_snapshot
from app.voice_profiles import voice_for
from app.code_bundle import zip_bundle
from app.office import export as office_export
from app.release_readiness import configured

router=APIRouter()
def enabled():
    return flag('UNIFIED_ENABLED') or (prepayment.mode() and bool(prepayment.invites()) and bool(env('OPENAI_API_KEY') and env('OPENAI_MODEL')))
def limits():
    return {'video':max(5,min(30,int(env('UNIFIED_MAX_VIDEO_SECONDS','5')),int(env('FILM_MAX_SECONDS','5')))), 'music':max(15,min(180,int(env('UNIFIED_MAX_MUSIC_SECONDS','15'))))}
def ready(p):
    from app.providers import image,audio,video
    from app.film_storage import configured as storage_ready
    if not enabled():raise HTTPException(503,'Unified AI production is not open yet')
    k=p['kind']
    if not env('OPENAI_API_KEY') or not env('OPENAI_MODEL'):raise HTTPException(503,'Planning engine unavailable')
    if p.get('voice_profile_id'):raise HTTPException(503,'Provider-specific custom voices require reauthorization')
    if p.get('auto_captions') and not flag('UNIFIED_CAPTIONS_ENABLED'):raise HTTPException(503,'Automatic captions not activated')
    for kind,setting in (('office','UNIFIED_OFFICE_ENABLED'),('research','UNIFIED_RESEARCH_ENABLED'),('photo_edit','UNIFIED_IMAGE_EDIT_ENABLED')):
        if k==kind and not flag(setting):raise HTTPException(503,'Workflow not activated')
    if k in ('photo','photo_edit','video') and not image.available():raise HTTPException(503,'Image provider unavailable')
    local=audio.mode()=='local'
    native=local and prepayment.mode() and native_audio.available() and k in ('voice','music')
    if k in ('voice','music') or (k=='video' and (p['narration'] or p['music'])):
        if not audio.available() or ((k=='music' or p['music']) and not audio.music_available()):raise HTTPException(503,'Audio provider unavailable')
        if audio.music_is_local() and (k=='music' or p['music']) and (not p['instrumental'] or not 15<=p['seconds']<=30):raise HTTPException(422,'Local music is instrumental, 15–30 seconds')
    if k in ('photo','photo_edit') and not (storage_ready() or pilot_images.available()):raise HTTPException(503,'Image storage unavailable')
    if k in ('voice','music','video') and not (storage_ready() or native):raise HTTPException(503,'Permanent media storage unavailable')
    if k in limits() and p['seconds']>(30 if native and k=='music' else limits()[k]):raise HTTPException(422,'Duration exceeds release limit')
    if k=='video' and env('VIDEO_PROVIDER_NATIVE_AUDIO','true').lower()!='true' and not p['narration']:raise HTTPException(422,'Selected video provider requires narration')
    if k=='video' and (not flag('FILM_ENABLED') or not video.available()):raise HTTPException(503,'Video provider unavailable')
    if (k=='music' or p['music']) and not (native or flag('UNIFIED_MUSIC_ENABLED')):raise HTTPException(503,'Music disabled')

@router.get('/unified',response_class=HTMLResponse)
def page():return Path('web/unified.html').read_text()
@router.get('/v1/unified/config')
def config():
    return {'enabled':enabled(),'prepayment_mode':prepayment.mode(),'private_image_pilot':pilot_images.available(),'membership_open':flag('MEMBERSHIP_SALES_ENABLED') and flag('PAID_CHECKOUT_ENABLED'),'credit_sales_open':flag('CINEMA_CREDIT_SALES_ENABLED') and flag('PAID_CHECKOUT_ENABLED'),'monthly_price_cents':billing.CATALOG['monthly'][1],'native_audio':prepayment.mode() and env('AUDIO_PROVIDER','local')=='local' and native_audio.available(),'music_enabled':enabled() and __import__('app.providers.audio',fromlist=['music_available']).music_available() and (flag('UNIFIED_MUSIC_ENABLED') or (prepayment.mode() and native_audio.available())),'video_enabled':enabled() and flag('FILM_ENABLED') and __import__('app.providers.video',fromlist=['available']).available() and __import__('app.film_storage',fromlist=['configured']).configured(),'max_video_seconds':limits()['video'],'max_music_seconds':30 if prepayment.mode() and native_audio.available() else limits()['music'],'voice_cloning':False,'approved_custom_voices':False,'code_execution':False,'captions_enabled':enabled() and flag('UNIFIED_CAPTIONS_ENABLED'),'office_enabled':enabled() and flag('UNIFIED_OFFICE_ENABLED'),'research_enabled':enabled() and flag('UNIFIED_RESEARCH_ENABLED'),'image_edit_enabled':enabled() and flag('UNIFIED_IMAGE_EDIT_ENABLED')}
@router.post('/v1/unified/quote')
def quote(body:Brief,request:Request):
    require_origin(request)
    n=units(body.model_dump(mode='json'))
    p=body.model_dump(mode='json');k=p['kind'];allowed=(k not in limits() or p['seconds']<=(30 if k=='music' and prepayment.mode() and native_audio.available() else limits()[k])) and (not p['music'] or p['seconds']<=limits()['music'])
    try:
        ready(p);usable=True
    except HTTPException:usable=False
    return {'credits':n,'within_pilot_wallet':n<=10,'within_release_limit':allowed,'generation_enabled':usable,'note':'Provisional retail credits, not a provider invoice or permission to generate.'}
@router.post('/v1/unified/jobs',status_code=202)
def create(body:Brief,request:Request,w=Depends(session)):
    require_origin(request)
    p=body.model_dump(mode='json',exclude={'request_id','max_credits'})
    ready(p)
    # New RunPod paths require explicit release or pilot approval; preserve existing non-GPU workflows.
    from app import core_launch
    from app.providers import image,audio,video
    if ((p['kind']=='photo' and env('IMAGE_PROVIDER').lower()=='runpod') or (p['kind']=='voice' and audio.mode()=='runpod') or (p['kind']=='video' and video.mode()=='runpod')):
        core_launch.require(p['kind'],w)
    n=units(p);wid=w['id']
    if n>body.max_credits or n>10:raise HTTPException(409,'Quote exceeds approved credits')
    with db() as c:
        member=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(wid,)).fetchone()
        if not prepayment.can_generate(member):raise HTTPException(403,'AI access requires an invitation during prepayment launch or an active membership')
        if p['kind'] in ('photo','photo_edit') and pilot_images.available() and not prepayment.invited(member):raise HTTPException(403,'Private image pilot requires an invitation')
        if p['kind'] in ('voice','music') and prepayment.mode() and native_audio.available() and not prepayment.invited(member):raise HTTPException(403,'Native audio pilot requires invitation')
        prepayment.grant(c,member)
        old=c.execute('SELECT id,state,credits,payload FROM unified_jobs WHERE workspace_id=%s AND request_id=%s',(wid,body.request_id)).fetchone()
        if old:
            if {k:v for k,v in old['payload'].items() if v is not None}!={k:v for k,v in p.items() if v is not None}:raise HTTPException(409,'Request ID reused')
            return {'id':old['id'],'state':old['state'],'credits':old['credits']}
        c.execute('SELECT pg_advisory_xact_lock(761725346)')
        if not rate(c,'unified:'+str(wid),5,86400):raise HTTPException(429,'Daily workflow limit')
        total=c.execute("SELECT coalesce(sum(credits),0) AS n FROM unified_jobs WHERE created_at>=now()-interval '24 hours'").fetchone()['n']
        if total+n>int(env('UNIFIED_DAILY_GLOBAL_CREDITS','30')):raise HTTPException(429,'Daily production cap reached')
        if c.execute("SELECT 1 FROM unified_jobs WHERE workspace_id=%s AND state IN ('queued','running','uncertain') LIMIT 1",(wid,)).fetchone():raise HTTPException(409,'A production is running or requires review')
        if body.parent_id and not c.execute("SELECT 1 FROM unified_jobs WHERE id=%s AND workspace_id=%s AND project_id IS NOT DISTINCT FROM %s AND kind='chat' AND state='complete'",(body.parent_id,wid,body.project_id)).fetchone():raise HTTPException(404,'Previous conversation turn not found')
        if body.voice_profile_id:voice_for(c,wid,body.voice_profile_id)
        ctx={}
        if body.project_id:
            project=own(c,body.project_id,wid,True)
            if project['revision']!=body.project_revision:raise HTTPException(409,'Project changed; reload and approve a new quote')
            recent=c.execute("SELECT kind,result FROM unified_jobs WHERE workspace_id=%s AND project_id=%s AND state='complete' AND kind IN ('chat','script','research') ORDER BY created_at DESC LIMIT 4",(wid,body.project_id)).fetchall()
            ctx=context_snapshot(project,recent)
            if body.source_image_id and not c.execute('SELECT 1 FROM unified_project_images WHERE id=%s AND workspace_id=%s AND project_id=%s',(body.source_image_id,wid,body.project_id)).fetchone():raise HTTPException(404,'Source image not found')
            if body.source_job_id:
                source=c.execute("SELECT result FROM unified_jobs WHERE id=%s AND workspace_id=%s AND project_id=%s AND state='complete' AND kind IN ('photo','photo_edit')",(body.source_job_id,wid,body.project_id)).fetchone()
                if not source or 'photo.jpg' not in (source['result'] or {}).get('assets',[]):raise HTTPException(404,'Source image not found')
            if body.parent_id and not c.execute('SELECT 1 FROM unified_jobs WHERE id=%s AND workspace_id=%s AND project_id=%s',(body.parent_id,wid,body.project_id)).fetchone():raise HTTPException(409,'Conversation belongs to another project')
        jid=uuid4();debit(c,wid,'unified:'+str(jid),n,cinema=True)
        c.execute('INSERT INTO unified_jobs(id,workspace_id,request_id,kind,payload,parent_id,credits,project_id,project_context) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)',(jid,wid,body.request_id,body.kind,Jsonb(p),body.parent_id,n,body.project_id,Jsonb(ctx)))
    wake('media');return {'id':jid,'state':'queued','credits':n}
@router.get('/v1/unified/jobs')
def jobs(w=Depends(session)):
    with db() as c:
        rows=c.execute("SELECT id,project_id,omni_run_id,depends_on,kind,payload->>'title' AS title,state,stage,credits,result,error,created_at,completed_at FROM unified_jobs WHERE workspace_id=%s ORDER BY created_at DESC LIMIT 30",(w['id'],)).fetchall()
        return {'jobs':rows,'credits':balance(c,w['id'],True)}
@router.get('/v1/unified/jobs/{jid}/download/{asset}')
def download(jid:UUID,asset:str,w=Depends(session)):
    # Only server-generated file names and tenant-scoped completed jobs.
    with db() as c:r=c.execute("SELECT result FROM unified_jobs WHERE id=%s AND workspace_id=%s AND state='complete'",(jid,w['id'])).fetchone()
    if not r or asset not in (r['result'] or {}).get('assets',[]):raise HTTPException(404,'Asset unavailable')
    if asset not in ('final.mp4','track.mp3','voice.mp3','photo.jpg','script.txt','code.txt','answer.txt','captions.srt'):raise HTTPException(404,'Asset unavailable')
    if r['result'].get('storage')=='native_database' and asset in native_assets.ALLOWED:
        from app.clip import origin
        return {'url':origin()+f'/v1/unified/jobs/{jid}/native/{asset}'}
    if asset=='photo.jpg' and r['result'].get('storage')=='private_database':
        from app.clip import origin
        return {'url':origin()+f'/v1/unified/jobs/{jid}/pilot-image'}
    return {'url':delivery_url(f'unified/{w["id"]}/{jid}/{asset}')}

@router.get('/v1/unified/jobs/{jid}/native/{asset}')
def native_download(jid:UUID,asset:str,w=Depends(session)):
    with db() as c:r=c.execute("SELECT result FROM unified_jobs WHERE id=%s AND workspace_id=%s AND state='complete'",(jid,w['id'])).fetchone()
    if not r or asset not in (r['result'] or {}).get('assets',[]):raise HTTPException(404,'Asset unavailable')
    raw=native_assets.get(jid,w['id'],asset)
    if raw is None:raise HTTPException(404,'Asset unavailable')
    return Response(raw,media_type=native_assets.ALLOWED[asset],headers={'Content-Disposition':f'attachment; filename="{asset}"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'})

@router.get('/v1/unified/jobs/{jid}/pilot-image')
def pilot_image(jid:UUID,w=Depends(session)):
    with db() as c:r=c.execute("SELECT 1 FROM unified_jobs WHERE id=%s AND workspace_id=%s AND state='complete'",(jid,w['id'])).fetchone()
    if not r:raise HTTPException(404,'Image unavailable')
    raw=pilot_images.get(jid,w['id'])
    if raw is None:raise HTTPException(404,'Image unavailable')
    return Response(raw,media_type='image/jpeg',headers={'Content-Disposition':'attachment; filename="lityfied-image.jpg"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'})


class MembershipPurchase(BaseModel):
    request_id:UUID

@router.get('/v1/unified/membership')
def membership(w=Depends(session)):
    result=billing.status(w)
    with db() as c:
        pending=c.execute("SELECT id FROM billing_orders WHERE workspace_id=%s AND sku='monthly' AND state='open' ORDER BY created_at DESC LIMIT 1",(w['id'],)).fetchone()
        credit_order=c.execute("SELECT id,units FROM billing_orders WHERE workspace_id=%s AND sku='cinema_clip' AND state='open' ORDER BY created_at DESC LIMIT 1",(w['id'],)).fetchone()
        current=c.execute('SELECT stripe_customer FROM workspaces WHERE id=%s',(w['id'],)).fetchone()
    return {**result,'prepayment_access':prepayment.invited(w),'monthly_price_cents':2000,'sales_enabled':flag('MEMBERSHIP_SALES_ENABLED'),'pending_order':pending['id'] if pending else None,'has_customer':bool(current['stripe_customer']),'pending_credit_order':credit_order}

@router.post('/v1/unified/membership/checkout')
def membership_checkout(body:MembershipPurchase,request:Request,w=Depends(session)):
    require_origin(request)
    return billing.checkout(w,body.request_id,'monthly')

@router.post('/v1/unified/membership/{order_id}/expire')
def expire_membership_checkout(order_id:UUID,request:Request,w=Depends(session)):
    require_origin(request)
    with db() as c:
        order=c.execute("SELECT 1 FROM billing_orders WHERE workspace_id=%s AND id=%s AND sku='monthly'",(w['id'],order_id)).fetchone()
    if not order:raise HTTPException(404,'Membership order not found')
    return billing.expire_order(w,order_id)

@router.post('/v1/unified/membership/portal')
def membership_portal(request:Request,w=Depends(session)):
    require_origin(request)
    return {'url':billing.portal(w)}

@router.get('/v1/unified/jobs/{jid}/code.zip')
def code_zip(jid:UUID,w=Depends(session)):
    with db() as c:r=c.execute("SELECT result FROM unified_jobs WHERE id=%s AND workspace_id=%s AND kind='code' AND state='complete'",(jid,w['id'])).fetchone()
    if not r or not (r['result'] or {}).get('files'):raise HTTPException(404,'Code package not available')
    return Response(zip_bundle(r['result']['files']),media_type='application/zip',headers={'Content-Disposition':'attachment; filename="lityfied-code.zip"'})

@router.get('/v1/unified/jobs/{jid}/office-file')
def office_file(jid:UUID,w=Depends(session)):
    with db() as c:r=c.execute("SELECT result FROM unified_jobs WHERE id=%s AND workspace_id=%s AND kind='office' AND state='complete'",(jid,w['id'])).fetchone()
    if not r or not r['result']:raise HTTPException(404,'Office file not available')
    result=r['result'];fmt=result['format']
    types={'docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation','pdf':'application/pdf'}
    if fmt not in types:raise HTTPException(404,'Unknown office format')
    return Response(office_export(result['content'],fmt),media_type=types[fmt],headers={'Content-Disposition':'attachment; filename="lityfied-output.'+fmt+'"'})

class CreditPurchase(BaseModel):
    request_id:UUID
    quantity:int=Field(ge=1,le=10,strict=True)

@router.post('/v1/unified/credits/checkout')
def credit_checkout(body:CreditPurchase,request:Request,w=Depends(session)):
    require_origin(request)
    if not billing.active(w):raise HTTPException(402,'Active membership required')
    return billing.checkout(w,body.request_id,'cinema_clip',body.quantity)

@router.post('/v1/unified/credits/{order_id}/expire')
def expire_credit_checkout(order_id:UUID,request:Request,w=Depends(session)):
    require_origin(request)
    with db() as c:
        order=c.execute("SELECT 1 FROM billing_orders WHERE workspace_id=%s AND id=%s AND sku='cinema_clip'",(w['id'],order_id)).fetchone()
    if not order:raise HTTPException(404,'Credit order not found')
    return billing.expire_order(w,order_id)

@router.get('/v1/unified/provider-status')
def provider_status():
    return {'configured':configured(),'note':'Configuration presence only. No provider authentication or generation test performed.'}

@router.post('/v1/unified/billing/{order_id}/reconcile')
def reconcile_checkout(order_id:UUID,request:Request,w=Depends(session)):
    require_origin(request)
    with db() as c:allowed=rate(c,'billing-return:'+str(w['id']),12,60)
    if not allowed:raise HTTPException(429,'Try again shortly')
    return billing.reconcile_order(w,order_id)
