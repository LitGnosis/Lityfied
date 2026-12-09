"""Durable, bounded RunPod submission and polling. No automatic POST retries."""
import logging, tempfile, time, subprocess, json
from pathlib import Path
from uuid import uuid4
from psycopg.types.json import Jsonb
from app.core import db
from app import prepayment, film_storage as storage
from app.advanced_media import enabled, NAMES
from app.providers import runpod_client as rp
from app.queue_signal import wait
log=logging.getLogger(__name__)


def claim():
    lease=uuid4()
    with db() as c:
        # A crash after POST but before saving its task ID is ambiguous. Do not resubmit.
        c.execute("UPDATE advanced_media_jobs SET state='uncertain',error='Submission interrupted; reconcile with RunPod',finished_at=now(),lease_id=NULL WHERE state='submitting' AND next_at<=now()")
        # Polling is read-only at RunPod and may be retried after a lease expires.
        row=c.execute("SELECT * FROM advanced_media_jobs WHERE state='submitted' AND next_at<=now() ORDER BY next_at FOR UPDATE SKIP LOCKED LIMIT 1").fetchone()
        if row:
            return c.execute("UPDATE advanced_media_jobs SET lease_id=%s,next_at=now()+interval '10 minutes' WHERE id=%s RETURNING *",(lease,row['id'])).fetchone()
        kinds=[k for k in NAMES if enabled(k)]
        if not kinds:return None
        # Global one in-flight advanced job; avoid concurrency with another advanced worker.
        c.execute('SELECT pg_advisory_xact_lock(761725369)')
        if c.execute("SELECT 1 FROM advanced_media_jobs WHERE state IN ('submitting','submitted','uncertain') LIMIT 1").fetchone():return None
        row=c.execute("SELECT * FROM advanced_media_jobs WHERE state='queued' AND kind=ANY(%s) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1",(kinds,)).fetchone()
        if not row:return None
        return c.execute("UPDATE advanced_media_jobs SET state='submitting',lease_id=%s,next_at=now()+interval '2 minutes' WHERE id=%s RETURNING *",(lease,row['id'])).fetchone()


def update(j,sql,args=()):
    with db() as c:
        return c.execute('UPDATE advanced_media_jobs SET '+sql+' WHERE id=%s AND lease_id=%s AND state=%s',(*args,j['id'],j['lease_id'],j['state'])).rowcount


def terminal(j,state,message):
    update(j,"state=%s,error=%s,finished_at=now(),lease_id=NULL",(state,message))


def submit(j):
    with db() as c:w=c.execute('SELECT * FROM workspaces WHERE id=%s',(j['workspace_id'],)).fetchone()
    from app.core_launch import permitted
    if not w or not prepayment.can_generate(w) or not permitted(j['kind'],w):return terminal(j,'failed','Generation access unavailable')
    if not enabled(j['kind']):
        return update(j,"state='queued',lease_id=NULL,next_at=now()")
    p=j['payload']; rid=str(j['id'])  # globally unique worker request ID, distinct from browser idempotency ID
    if j['kind']=='music':
        data={k:p[k] for k in ('prompt','lyrics','seconds','instrumental','seed')}
    else:
        data={**j['input_keys'],'rights_confirmed':True,'seed':p['seed']}
        # Check owned objects before initiating a GPU job.
        try:
            for key,maxbytes in ((data['input_key'],20_000_000),(data['audio_key'],16_000_000)):
                h=storage.client().head_object(Bucket=storage.bucket(),Key=key)
                if not 0<h['ContentLength']<=maxbytes:raise ValueError('Input size')
            with tempfile.TemporaryDirectory() as d:
                audio=Path(d)/'source.mp3'
                storage.download(data['audio_key'],audio)
                if audio.stat().st_size>16_000_000:raise ValueError('Audio size')
                info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(audio)],timeout=30))
                if not any(x['codec_type']=='audio' for x in info['streams']) or not 1<=float(info['format']['duration'])<=30:raise ValueError('Dialogue duration must be 1–30 seconds')
        except Exception:return terminal(j,'failed','Input media unavailable or too large')
    # Renew the claim after storage preflight; never submit on a lost lease.
    if not update(j,"next_at=now()+interval '2 minutes'"):return
    # A failure to receive a response does not prove RunPod rejected the request.
    try:task=rp.task_id(rp.call('POST','run',json={'input':{'kind':j['kind'],'request_id':rid,**data}})['id'])
    except __import__('app.runpod_budget',fromlist=['BudgetUnavailable']).BudgetUnavailable:
        return terminal(j,'failed','GPU reservation budget unavailable or reached')
    except Exception:return terminal(j,'uncertain','GPU submission outcome unknown; reconcile before retry')
    update(j,"state='submitted',provider_task=%s,submitted_at=now(),next_at=now()+interval '5 seconds',lease_id=NULL",(task,))


def verify_media(path,kind,expected_seconds):
    raw=subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)],timeout=30)
    info=json.loads(raw); streams={s['codec_type'] for s in info['streams']}; duration=float(info['format']['duration'])
    if kind=='music':
        if 'audio' not in streams or 'video' in streams or not 0<duration<=132 or abs(duration-expected_seconds)>max(2,expected_seconds*.1):raise ValueError('Unexpected music output')
    elif not {'video','audio'}<=streams or not 0<duration<=30.5:raise ValueError('Unexpected dialogue output')
    return duration


def finalize(j,o):
    key=f'unified/{j["workspace_id"]}/advanced/{j["id"]}/{NAMES[j["kind"]]}'
    s3=storage.client(); bucket=storage.bucket()
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/NAMES[j['kind']]
        rp.download_verified(s3,bucket,o['key'],path,o['sha256'],o['bytes'])
        seconds=verify_media(path,j['kind'],j['payload'].get('seconds'))
        # Upload verified bytes to the permanent tenant prefix. Never make the bucket public.
        s3.upload_file(str(path),bucket,key,ExtraArgs={'ContentType':o['mime'],'Metadata':{'sha256':o['sha256']}})
        head=s3.head_object(Bucket=bucket,Key=key)
        if head['ContentLength']!=o['bytes'] or head['Metadata'].get('sha256')!=o['sha256']:raise ValueError('Permanent storage metadata mismatch')
    result={'mime':o['mime'],'bytes':o['bytes'],'sha256':o['sha256'],'seconds':seconds,
            'model':'ACE-Step-1.5-turbo' if j['kind']=='music' else 'SadTalker'}
    update(j,"state='complete',output_key=%s,result=%s,finished_at=now(),lease_id=NULL,error=NULL",(key,Jsonb(result)))


def poll(j):
    from datetime import datetime,timezone
    if not j['submitted_at'] or (datetime.now(timezone.utc)-j['submitted_at']).total_seconds()>5400:
        return terminal(j,'uncertain','GPU status deadline; reconcile in RunPod')
    try:d=rp.poll(j['provider_task'])
    except Exception:
        return update(j,"next_at=now()+interval '30 seconds',lease_id=NULL")
    state=d.get('status')
    if state in rp.ACTIVE:return update(j,"next_at=now()+interval '10 seconds',lease_id=NULL")
    if state in rp.FAILED:return terminal(j,'failed','RunPod reported '+state)
    if state!='COMPLETED':return terminal(j,'uncertain','Unexpected GPU status; reconcile')
    try:o=rp.output(d,j['kind'],str(j['id']));finalize(j,o)
    except Exception as exc:
        log.warning('Advanced output finalization %s: %s',j['id'],type(exc).__name__)
        # Retry only retrieval/promotion of the same output, never GPU inference.
        update(j,"next_at=now()+interval '45 seconds',lease_id=NULL")


def work_one():
    j=claim()
    if not j:return False
    if j['state']=='submitting':submit(j)
    else:poll(j)
    return True


def run():
    while True:
        try:
            if not work_one():wait('advanced-media')
        except Exception as exc:
            log.error('Advanced worker loop: %s',type(exc).__name__);time.sleep(5)
