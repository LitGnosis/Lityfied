"""Protected, durable production diagnostics. No customer rows, payments or messages.
Paid generation is explicit, rate-limited, never blindly retried, and uses the
same provider adapters and FFmpeg as the normal media worker.
"""
import hmac,logging,re,time,tempfile
from pathlib import Path
from uuid import UUID,uuid4,uuid5,NAMESPACE_URL
from urllib.parse import quote
from fastapi import APIRouter,Depends,Header,HTTPException
from pydantic import BaseModel
from psycopg.types.json import Jsonb
from app.core import db,env,flag
from app.queue_signal import connection,wake,wait
from app import billing,film_storage as storage,film_providers as provider,film_encode as encode
from app.cinema_economics import engine,FAL_ENDPOINTS
from tools.provider_health import get

router=APIRouter(prefix='/api/admin/live-verify')
log=logging.getLogger(__name__)
LOCK=812534913
class VerifyRequest(BaseModel):
    request_id:UUID
    generate:bool=False

def admin(authorization:str=Header(default='')):
    secret=env('LIVE_VERIFY_ADMIN_TOKEN')
    if len(secret)<32:raise HTTPException(503,'Live verifier admin token not configured')
    if not hmac.compare_digest(authorization.encode(),('Bearer '+secret).encode()):
        raise HTTPException(401,'Invalid administrator token')

@router.post('',status_code=202,dependencies=[Depends(admin)])
def submit(body:VerifyRequest):
    if body.generate and not flag('LIVE_VERIFY_PAID_ENABLED'):
        raise HTTPException(409,'Paid verification is not enabled')
    with db() as c:
        c.execute('SELECT pg_advisory_xact_lock(%s)',(LOCK,))
        existing=c.execute('SELECT * FROM admin_live_verifications WHERE id=%s',(body.request_id,)).fetchone()
        if existing:
            if existing['generate']!=body.generate:raise HTTPException(409,'Request ID reused with different options')
            return existing
        if c.execute("SELECT 1 FROM admin_live_verifications WHERE state IN ('queued','running') LIMIT 1").fetchone():
            raise HTTPException(409,'Another verification is in progress')
        if c.execute("SELECT 1 FROM admin_live_verifications WHERE created_at>now()-interval '1 hour' AND generate=%s LIMIT 1",(body.generate,)).fetchone():
            raise HTTPException(429,'One verification per hour for each mode')
        if body.generate and c.execute("SELECT 1 FROM admin_live_verifications WHERE generate AND created_at>now()-interval '24 hours' LIMIT 1").fetchone():
            raise HTTPException(429,'One paid generation per 24 hours')
        row=c.execute('INSERT INTO admin_live_verifications(id,generate) VALUES(%s,%s) RETURNING *',(body.request_id,body.generate)).fetchone()
    wake('live-verify')
    return row

@router.get('',dependencies=[Depends(admin)])
def latest():
    with db() as c:
        row=c.execute('SELECT * FROM admin_live_verifications ORDER BY created_at DESC LIMIT 1').fetchone()
    if not row:raise HTTPException(404,'No verification run')
    return row

@router.get('/{run_id}',dependencies=[Depends(admin)])
def status(run_id:UUID):
    with db() as c:row=c.execute('SELECT * FROM admin_live_verifications WHERE id=%s',(run_id,)).fetchone()
    if not row:raise HTTPException(404,'Verification run not found')
    return row

def require(*keys):
    if any(not env(k).strip() for k in keys):raise ValueError('Required provider configuration missing')

def pg_probe():
    marker=str(uuid4())
    with db() as c:
        c.execute('CREATE TEMP TABLE live_verify_probe (marker text PRIMARY KEY) ON COMMIT DROP')
        c.execute('INSERT INTO live_verify_probe VALUES(%s)',(marker,))
        if c.execute('SELECT marker FROM live_verify_probe').fetchone()['marker']!=marker:raise RuntimeError('Database readback mismatch')
        c.execute('DELETE FROM live_verify_probe WHERE marker=%s',(marker,))
        if c.execute('SELECT count(*) AS n FROM live_verify_probe').fetchone()['n']!=0:raise RuntimeError('Database delete mismatch')
    return 'transactional read/write/delete passed'

def redis_probe():
    r=connection()
    if not r:raise ValueError('Redis not configured')
    key='lityfied:verify:'+str(uuid4())
    try:
        with r.pipeline(transaction=True) as p:
            p.lpush(key,'verify').expire(key,60).execute()
        if r.rpop(key)!=b'verify':raise RuntimeError('Queue readback mismatch')
        return 'isolated queue push/pop passed'
    finally:
        try:r.delete(key)
        finally:r.close()

def stripe_probe():
    require('STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET')
    # Authenticated request plus validation of each configured, server-owned price.
    billing.stripe_call('GET','account')
    enabled=[]
    for sku,(_,_,_,key) in billing.CATALOG.items():
        if env(key):
            billing.price_for(sku)
            enabled.append(sku)
    if not enabled:raise ValueError('No configured price IDs')
    if flag('MEMBERSHIP_SALES_ENABLED') and 'monthly' not in enabled:raise ValueError('Membership price missing')
    if flag('CINEMA_CREDIT_SALES_ENABLED') and 'cinema_clip' not in enabled:raise ValueError('Cinema credit price missing')
    if flag('FILM_SALES_ENABLED') and 'cinema_120' not in enabled:raise ValueError('Feature price missing')
    return 'authenticated; validated prices: '+', '.join(enabled)

def email_probe():
    require('MAIL_FROM')
    p=env('EMAIL_PROVIDER','resend').lower()
    if p=='resend':
        require('RESEND_API_KEY')
        get('https://api.resend.com/domains',{'Authorization':'Bearer '+env('RESEND_API_KEY')})
    elif p=='sendgrid':
        require('SENDGRID_API_KEY')
        get('https://api.sendgrid.com/v3/scopes',{'Authorization':'Bearer '+env('SENDGRID_API_KEY')})
    else:raise ValueError('Invalid email provider')
    return p+' authenticated; no email sent'

def sms_probe():
    require('TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN','TWILIO_FROM')
    sid=env('TWILIO_ACCOUNT_SID')
    if not re.fullmatch(r'AC[a-fA-F0-9]{32}',sid):raise ValueError('Invalid account SID')
    get('https://api.twilio.com/2010-04-01/Accounts/'+sid+'.json',{},auth=(sid,env('TWILIO_AUTH_TOKEN')))
    return 'Twilio authenticated; no SMS sent'

def storage_probe():
    require('S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY')
    k='admin-live-verify/'+str(uuid4())+'/probe.txt'
    payload=uuid4().bytes
    client=storage.client()
    try:
        client.put_object(Bucket=storage.bucket(),Key=k,Body=payload,ContentType='application/octet-stream')
        response=client.get_object(Bucket=storage.bucket(),Key=k)
        try:
            if response['Body'].read()!=payload:raise RuntimeError('Storage readback mismatch')
        finally:response['Body'].close()
    finally:client.delete_object(Bucket=storage.bucket(),Key=k)
    return 'private object upload/download/delete passed'

def github_probe():
    from app.github_sync import probe
    return probe()

def adobe_probe():
    from app.adobe import access_token
    access_token()
    return 'Adobe IMS OAuth authenticated; generation not tested by this probe'

def openai_probe():
    require('OPENAI_API_KEY','OPENAI_MODEL','OPENAI_IMAGE_MODEL')
    for name in ('OPENAI_MODEL','OPENAI_IMAGE_MODEL'):
        get('https://api.openai.com/v1/models/'+quote(env(name),safe=''),{'Authorization':'Bearer '+env('OPENAI_API_KEY')})
    return 'text and image model metadata authenticated'

def elevenlabs_probe():
    require('ELEVENLABS_API_KEY')
    get('https://api.elevenlabs.io/v1/models',{'xi-api-key':env('ELEVENLABS_API_KEY')})
    return 'ElevenLabs authenticated; no separate speech call'

def generation(run_id):
    if not flag('LIVE_VERIFY_PAID_ENABLED'):raise ValueError('Paid verification disabled')
    require('OPENAI_API_KEY','OPENAI_IMAGE_MODEL','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY')
    mode=env('LIVE_VERIFY_VIDEO_ENGINE') or engine()
    if mode not in (*FAL_ENDPOINTS,'runway','ltx'):raise ValueError('Unsupported test engine')
    if mode in FAL_ENDPOINTS:
        require('FAL_KEY')
        provider.check_fal_price(mode)
    elif mode=='ltx':
        require('FAL_KEY')
        from app import ltx
        ltx.check_price()
    else:require('RUNWAY_API_KEY','RUNWAY_OUTPUT_HOSTS')
    if mode not in ('heygen','ltx'):require('ELEVENLABS_API_KEY','ELEVENLABS_VOICE_ID')
    k='admin-live-verify/'+str(run_id)+'/source.jpg'
    client=storage.client()
    film={'style':'Cinematic landscape, original fictional scene'}
    shot={'duration_seconds':5,'plan':{'image':'A small paper boat floating on a peaceful pond at sunrise, landscape composition','motion':'Five seconds of gentle camera movement following a paper boat, soft water and birdsong, no people or text','narration':'A quiet morning begins.'}}
    try:
        storage.put_bytes(k,provider.image(film,shot),'image/jpeg')
        url=storage.signed(k)
        task=ltx.submit(url,shot['plan']['motion']) if mode=='ltx' else provider.video_submit(mode,url,shot)
        deadline=time.monotonic()+600
        while True:
            if time.monotonic()>=deadline:raise TimeoutError('Provider completion not confirmed')
            p=ltx.status(task) if mode=='ltx' else provider.video_status(mode,task)
            if p['status']=='SUCCEEDED':break
            if p['status'] in ('FAILED','CANCELED','CANCELLED'):raise RuntimeError('Provider reported generation failure')
            time.sleep(8)
        with tempfile.TemporaryDirectory() as folder:
            raw=Path(folder)/'raw.mp4';out=Path(folder)/'final.mp4'
            provider.fetch_video(p['output'][0],raw,'heygen' if mode=='ltx' else mode)
            if mode in ('heygen','ltx'):encode.normalize_native(raw,out,5)
            else:
                audio=Path(folder)/'voice.mp3';audio.write_bytes(provider.voice(shot));encode.normalize(raw,audio,out)
            encode.check(out,5)
            final='admin-live-verify/'+str(run_id)+'/final.mp4'
            try:
                storage.upload(final,out)
                if client.head_object(Bucket=storage.bucket(),Key=final)['ContentLength']!=out.stat().st_size:raise RuntimeError('Output upload mismatch')
            finally:client.delete_object(Bucket=storage.bucket(),Key=final)
        return mode+' generated and validated a five-second audio/video MP4; test files deleted'
    finally:client.delete_object(Bucket=storage.bucket(),Key=k)

def checkpoint(run_id,report):
    with db() as c:
        c.execute("UPDATE admin_live_verifications SET report=%s WHERE id=%s AND state='running'",(Jsonb(report),run_id))

def native_audio_probe():
    from app import native_audio
    if not native_audio.available():raise ValueError('Native audio not enabled')
    audio,srt,duration=native_audio.speech('Lityfied native production test.')
    if not audio or not srt or duration<=0:raise ValueError('Native speech output invalid')
    if not native_audio.music('Original instrumental verification',15):raise ValueError('Native music output invalid')
    return 'Local synthetic narration, timed captions and procedural MP3 passed; no provider calls'

def work_one():
    with db() as c:
        c.execute("""UPDATE admin_live_verifications SET state='uncertain',finished_at=now()
            WHERE state='running' AND started_at<now()-interval '45 minutes'""")
        row=c.execute("""WITH next AS (SELECT id FROM admin_live_verifications WHERE state='queued'
            ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
            UPDATE admin_live_verifications v SET state='running',started_at=now()
            FROM next WHERE v.id=next.id RETURNING v.*""").fetchone()
    if not row:return False
    rid=row['id'];report={}
    probes={'postgresql':pg_probe,'redis_queue':redis_probe,'stripe':stripe_probe,'email':email_probe,'sms':sms_probe,'cloud_storage':storage_probe,'github_webhook_sync':github_probe,'adobe_oauth':adobe_probe,'openai':openai_probe,'elevenlabs':elevenlabs_probe,'native_audio':native_audio_probe}
    from app.prepayment import mode
    for name,fn in probes.items():
        if name=='stripe' and mode():
            report[name]={'status':'skipped','detail':'Live payments deferred by owner'}
            checkpoint(rid,report)
            continue
        try:report[name]={'status':'pass','detail':fn()}
        except Exception as exc:report[name]={'status':'fail','error_type':type(exc).__name__}
        checkpoint(rid,report)
    uncertain=False
    if row['generate']:
        if any(report[k]['status']!='pass' for k in ('postgresql','redis_queue','cloud_storage')):
            report['ai_generation']={'status':'fail','detail':'Required infrastructure probe failed; no paid call'}
        else:
            report['ai_generation']={'status':'running'}
            checkpoint(rid,report)
            try:report['ai_generation']={'status':'pass','detail':generation(rid)}
            except Exception as exc:
                uncertain=True
                report['ai_generation']={'status':'fail','error_type':type(exc).__name__,'detail':'No automatic paid retry; provider outcome may require reconciliation'}
    else:report['ai_generation']={'status':'skipped','detail':'Request generate=true for a paid test'}
    state='uncertain' if uncertain else ('passed' if all(x['status'] in ('pass','skipped') for x in report.values()) else 'failed')
    with db() as c:
        c.execute("UPDATE admin_live_verifications SET state=%s,report=%s,finished_at=now() WHERE id=%s AND state='running'",(state,Jsonb(report),rid))
    log.info('Production verification %s: %s',state,', '.join(name+'='+value['status'] for name,value in report.items()))
    return True

def enqueue_boot_verification():
    # Once per Render revision, metadata/read-write probes only. Paid video is
    # never triggered by deployment or an automatic retry.
    sha=env('RENDER_GIT_COMMIT')
    if env('LIVE_VERIFY_ON_BOOT','true').lower()!='true' or not re.fullmatch(r'[0-9a-f]{40}',sha):return
    rid=uuid5(NAMESPACE_URL,'lityfied-live-verify:'+sha+':'+env('LIVE_VERIFY_REVISION','1'))
    with db() as c:
        c.execute('SELECT pg_advisory_xact_lock(%s)',(LOCK,))
        if c.execute('SELECT 1 FROM admin_live_verifications WHERE id=%s',(rid,)).fetchone():return
        if c.execute("SELECT 1 FROM admin_live_verifications WHERE state IN ('queued','running') LIMIT 1").fetchone():return
        c.execute('INSERT INTO admin_live_verifications(id,generate) VALUES(%s,false) ON CONFLICT DO NOTHING',(rid,))
    wake('live-verify')

def run():
    while True:
        try:
            enqueue_boot_verification()
            if not work_one():wait('live-verify')
        except Exception as exc:
            log.warning('Live verifier loop: %s',type(exc).__name__)
            time.sleep(5)
