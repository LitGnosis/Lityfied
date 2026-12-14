"""Private native instrumental and exact reviewed fixed-voice lane."""
import base64, json, os, re, shutil, signal, subprocess, sys, tempfile
from uuid import UUID
from pathlib import Path
from threading import Event

from tools.colocated_workers import AUTH, report_progress

# Already-admitted invited jobs only. A voice row must match an explicitly
# reviewed immutable UUID and exact UTF-8 prompt SHA-256. No external fallback.
CLAIM = """WITH chosen AS (
  SELECT j.id FROM public.unified_jobs j
  JOIN public.workspaces w ON w.id=j.workspace_id
  WHERE j.state='queued' AND j.stage='plan'
    AND j.next_at<=now() AND j.started_at IS NULL
    AND j.checkpoint='{}'::jsonb AND j.omni_run_id IS NULL AND j.depends_on IS NULL
    AND NOT w.billing_hold AND lower(w.owner_email)=ANY(%s)
    AND j.payload->'rights'='true'::jsonb
    AND jsonb_typeof(j.payload->'prompt')='string'
    AND (j.payload->'voice_profile_id' IS NULL OR j.payload->'voice_profile_id'='null'::jsonb)
    AND (
      (j.kind='music' AND j.payload->>'kind'='music' AND j.payload->'instrumental'='true'::jsonb
       AND j.payload->>'seconds' IN ('15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30')
       AND length(j.payload->>'prompt') BETWEEN 3 AND 12000)
      OR (j.kind='voice' AND j.payload->>'kind'='voice' AND j.id=%s::uuid
       AND pg_catalog.sha256(pg_catalog.convert_to(j.payload->>'prompt','UTF8'))=pg_catalog.decode(%s,'hex')
       AND length(j.payload->>'prompt') BETWEEN 3 AND 600)
    )
    AND NOT EXISTS (SELECT 1 FROM public.native_assets a WHERE a.job_id=j.id)
  ORDER BY j.next_at,j.created_at FOR UPDATE OF j SKIP LOCKED LIMIT 1)
 UPDATE public.unified_jobs j SET state='running',started_at=now()
 FROM chosen WHERE j.id=chosen.id
 RETURNING j.id,j.workspace_id,j.started_at,j.kind,j.payload->>'prompt' AS prompt,
           CASE WHEN j.kind='music' THEN (j.payload->>'seconds')::integer ELSE NULL END AS seconds"""

def policy(env):
    if (env.get('LITYFIED_COLOCATED_WORKERS')!=AUTH
        or env.get('LITYFIED_MEDIA_PROVIDER_FENCE')!='true'
        or env.get('LITYFIED_COLOCATED_MEDIA_MODE') not in ('native-instrumental-only','native-owner-audio')
        or env.get('NATIVE_AUDIO_ENABLED')!='true'
        or env.get('PREPAYMENT_MODE')!='true'
        or env.get('PAID_CHECKOUT_ENABLED','false').lower()!='false'
        or env.get('AUDIO_PROVIDER','local').lower()!='local'):
        raise ValueError('Native media lane is not authorized')
    invites=sorted({x.strip().casefold() for x in env.get('PREPAYMENT_INVITE_EMAILS','').split(',') if x.strip()})
    if not invites:
        raise ValueError('No invitation scope')
    if env.get('LITYFIED_COLOCATED_MEDIA_MODE')=='native-instrumental-only':
        return invites,None,None
    raw=env.get('LITYFIED_REVIEWED_VOICE_JOB_ID')
    digest=env.get('LITYFIED_REVIEWED_VOICE_PROMPT_SHA256')
    if not raw and not digest:
        return invites,None,None
    if not raw or not digest:
        raise ValueError('Incomplete voice approval')
    job=UUID(raw)
    if not job.int or not re.fullmatch('[a-f0-9]{64}',digest):
        raise ValueError('Exact reviewed voice job and prompt required')
    return invites,job,digest

def synthesize(prompt, seconds):
    # Invoke the existing deterministic engine in a bounded process with no
    # database or provider settings. It hashes the brief, never speaks it.
    return subprocess.run([sys.executable,'-B','-m','tools.colocated_native_media','--render'],
        input=json.dumps([prompt,seconds]).encode(),capture_output=True,check=True,timeout=16,
        env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PYTHONDONTWRITEBYTECODE':'1'}).stdout

def voice_render(prompt):
    result=subprocess.run([sys.executable,'-B','-m','tools.colocated_native_media','--render-voice'],
        input=json.dumps(prompt).encode(),capture_output=True,check=True,timeout=16,
        env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PYTHONDONTWRITEBYTECODE':'1'})
    audio,srt,duration=json.loads(result.stdout)
    return {'voice.mp3':base64.b64decode(audio,validate=True),'captions.srt':base64.b64decode(srt,validate=True)},duration

def validate_voice(audio,srt,duration):
    if not 0.1<=duration<=60 or not 0<len(audio)<=1_000_000 or not 0<len(srt)<=16_000:
        raise ValueError('Voice output exceeds bounded pilot')
    def millis(stamp):
        h,m,s,ms=map(int,re.split('[:,]',stamp))
        return ((h*60+m)*60+s)*1000+ms
    last=0
    for i,cue in enumerate(srt.decode().strip().split('\n\n'),1):
        lines=cue.splitlines()
        if len(lines)!=3 or lines[0]!=str(i) or not lines[2].strip(): raise ValueError('Invalid cue')
        match=re.fullmatch(r'(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})',lines[1])
        if not match: raise ValueError('Invalid caption time')
        start,end=map(millis,match.groups())
        if start!=last or end<=start: raise ValueError('Caption order mismatch')
        last=end
    if abs(last/1000-duration)>.02: raise ValueError('Caption duration mismatch')
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/'voice.mp3'
        path.write_bytes(audio)
        probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)],timeout=3))
        if len(probe['streams'])!=1 or probe['streams'][0]['codec_name']!='mp3' or abs(float(probe['format']['duration'])-duration)>.2:
            raise ValueError('Unexpected voice media format')
        subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-i',str(path),'-f','null','-'],check=True,timeout=3,capture_output=True)

def work(invites, *, db, voice_job=None, voice_digest=None, synthesize=synthesize, render_voice=voice_render, progress=report_progress):
    from psycopg.types.json import Jsonb
    with db() as c:
        j=c.execute(CLAIM,(invites,voice_job,voice_digest)).fetchone()
    progress('claim')
    if not j:
        return False
    bind=(j['id'],j['workspace_id'],j['started_at'])
    try:
        if j['kind']=='voice':
            import hashlib
            if j['id']!=voice_job or hashlib.sha256(j['prompt'].encode()).hexdigest()!=voice_digest:
                raise ValueError('Voice review evidence mismatch')
            outputs,duration=render_voice(j['prompt'])
            if set(outputs)!={'voice.mp3','captions.srt'}: raise ValueError('Voice assets missing')
            validate_voice(outputs['voice.mp3'],outputs['captions.srt'],duration)
            engine='native_synthetic_voice'
        else:
            data=synthesize(j['prompt'],j['seconds'])
            if not 0<len(data)<=8_000_000 or not (data.startswith(b'ID3') or data[:1]==b'\xff'):
                raise ValueError('Invalid local audio')
            outputs,duration,engine={'track.mp3':data},j['seconds'],'native_procedural_instrumental'
        with db() as c:
            c.execute('SELECT pg_advisory_xact_lock(761725356)')
            owner=c.execute("SELECT lower(owner_email) AS email,billing_hold FROM public.workspaces WHERE id=%s FOR SHARE",(j['workspace_id'],)).fetchone()
            if not owner or owner['billing_hold'] or owner['email'] not in invites: raise ValueError('Owner scope changed')
            n=c.execute('SELECT coalesce(sum(octet_length(data)),0) AS n FROM public.native_assets').fetchone()['n']
            if n+sum(map(len,outputs.values()))>64_000_000: raise ValueError('Native asset quota reached')
            result=Jsonb({'assets':list(outputs),'storage':'native_database','engine':engine,'duration_seconds':duration})
            complete=c.execute("""UPDATE public.unified_jobs
                SET state='complete',stage='done',completed_at=now(),result=%s,error=NULL
                WHERE id=%s AND workspace_id=%s AND started_at=%s AND state='running'
                RETURNING id""",(result,*bind)).fetchone()
            if not complete: raise RuntimeError('Lease changed')
            for name,data in outputs.items():
                c.execute("INSERT INTO public.native_assets(job_id,workspace_id,name,data) VALUES(%s,%s,%s,%s)",(j['id'],j['workspace_id'],name,data))
    except Exception:
        # Do not mutate billing or retry potentially interrupted work.
        with db() as c:
            c.execute("""UPDATE public.unified_jobs SET state='uncertain',error='Native job needs review'
                WHERE id=%s AND workspace_id=%s AND started_at=%s AND state='running'""",bind)
        print('Native audio job held for review; unrelated jobs remain available', file=sys.stderr, flush=True)
        return True
    progress('completed')
    return True

def main():
    if sys.argv[1:]==['--render-voice']:
        try:
            prompt=json.loads(sys.stdin.buffer.read(16_000))
            if not isinstance(prompt,str) or not 3<=len(prompt)<=600: return 1
            from app.native_audio import speech
            audio,srt,duration=speech(prompt)
            validate_voice(audio,srt,duration)
            sys.stdout.write(json.dumps([base64.b64encode(audio).decode(),base64.b64encode(srt).decode(),duration]))
            return 0
        except Exception:
            return 1
    if sys.argv[1:]==['--render']:
        try:
            prompt,seconds=json.loads(sys.stdin.buffer.read(64_000))
            if type(seconds) is not int or not 15<=seconds<=30 or not isinstance(prompt,str) or not 3<=len(prompt)<=12000:
                return 1
            from app.native_audio import music
            sys.stdout.buffer.write(music(prompt,seconds))
            return 0
        except Exception:
            return 1
    if sys.argv[1:]: return 2
    try:
        invites,voice_job,voice_digest=policy(os.environ)
        if voice_job and not shutil.which('espeak-ng'):
            print('Local voice tooling unavailable; voice jobs remain queued', file=sys.stderr, flush=True)
            voice_job=voice_digest=None
        from app.core import db
        stopping=Event()
        for sig in (signal.SIGTERM,signal.SIGINT):
            signal.signal(sig,lambda *_:stopping.set())
        while not stopping.is_set():
            work(invites,db=db,voice_job=voice_job,voice_digest=voice_digest)
            stopping.wait(1)
        return 0
    except Exception:
        print('FAIL CLOSED: native audio worker needs review', file=sys.stderr, flush=True)
        return 1
if __name__=='__main__': sys.exit(main())
