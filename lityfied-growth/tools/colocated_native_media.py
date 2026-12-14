"""Private existing native-instrumental queue lane, with no provider adapters."""
import json, os, signal, subprocess, sys
from pathlib import Path
from threading import Event

from tools.colocated_workers import AUTH, report_progress

# Only already-admitted, invited, provider-free instrumental jobs. No speech,
# render, customer mail, moderation bypass for speech, or provider fallback.
CLAIM = """WITH chosen AS (
  SELECT j.id FROM public.unified_jobs j
  JOIN public.workspaces w ON w.id=j.workspace_id
  WHERE j.kind='music' AND j.state='queued' AND j.stage='plan'
    AND j.next_at<=now() AND j.started_at IS NULL
    AND j.checkpoint='{}'::jsonb AND j.omni_run_id IS NULL AND j.depends_on IS NULL
    AND NOT w.billing_hold AND lower(w.owner_email)=ANY(%s)
    AND j.payload->'rights'='true'::jsonb AND j.payload->'instrumental'='true'::jsonb
    AND j.payload->>'kind'='music' AND j.payload->>'seconds' IN
      ('15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30')
    AND jsonb_typeof(j.payload->'prompt')='string'
    AND length(j.payload->>'prompt') BETWEEN 3 AND 12000
    AND (j.payload->'voice_profile_id' IS NULL OR j.payload->'voice_profile_id'='null'::jsonb)
    AND NOT EXISTS (SELECT 1 FROM public.native_assets a WHERE a.job_id=j.id)
  ORDER BY j.next_at,j.created_at FOR UPDATE OF j SKIP LOCKED LIMIT 1)
 UPDATE public.unified_jobs j SET state='running',started_at=now()
 FROM chosen WHERE j.id=chosen.id
 RETURNING j.id,j.workspace_id,j.started_at,j.payload->>'prompt' AS prompt,
           (j.payload->>'seconds')::integer AS seconds"""

def policy(env):
    if (env.get('LITYFIED_COLOCATED_WORKERS')!=AUTH
        or env.get('LITYFIED_MEDIA_PROVIDER_FENCE')!='true'
        or env.get('LITYFIED_COLOCATED_MEDIA_MODE')!='native-instrumental-only'
        or env.get('NATIVE_AUDIO_ENABLED')!='true'
        or env.get('PREPAYMENT_MODE')!='true'
        or env.get('PAID_CHECKOUT_ENABLED','false').lower()!='false'
        or env.get('AUDIO_PROVIDER','local').lower()!='local'):
        raise ValueError('Native media lane is not authorized')
    invites=sorted({x.strip().casefold() for x in env.get('PREPAYMENT_INVITE_EMAILS','').split(',') if x.strip()})
    if not invites:
        raise ValueError('No invitation scope')
    return invites

def synthesize(prompt, seconds):
    # Invoke the existing deterministic engine in a bounded process with no
    # database or provider settings. It hashes the brief, never speaks it.
    return subprocess.run([sys.executable,'-B','-m','tools.colocated_native_media','--render'],
        input=json.dumps([prompt,seconds]).encode(),capture_output=True,check=True,timeout=16,
        env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PYTHONDONTWRITEBYTECODE':'1'}).stdout

def work(invites, *, db, synthesize=synthesize, progress=report_progress):
    from psycopg.types.json import Jsonb
    with db() as c:
        j=c.execute(CLAIM,(invites,)).fetchone()
    progress('claim')
    if not j:
        return False
    bind=(j['id'],j['workspace_id'],j['started_at'])
    try:
        data=synthesize(j['prompt'],j['seconds'])
        if not 0<len(data)<=8_000_000 or not (data.startswith(b'ID3') or data[:1]==b'\xff'):
            raise ValueError('Invalid local audio')
        with db() as c:
            c.execute('SELECT pg_advisory_xact_lock(761725356)')
            owner=c.execute("SELECT lower(owner_email) AS email,billing_hold FROM public.workspaces WHERE id=%s FOR SHARE",(j['workspace_id'],)).fetchone()
            if not owner or owner['billing_hold'] or owner['email'] not in invites: raise ValueError('Owner scope changed')
            n=c.execute('SELECT coalesce(sum(octet_length(data)),0) AS n FROM public.native_assets').fetchone()['n']
            if n+len(data)>64_000_000: raise ValueError('Native asset quota reached')
            result=Jsonb({'assets':['track.mp3'],'storage':'native_database','engine':'native_procedural_instrumental','duration_seconds':j['seconds']})
            complete=c.execute("""UPDATE public.unified_jobs
                SET state='complete',stage='done',completed_at=now(),result=%s,error=NULL
                WHERE id=%s AND workspace_id=%s AND started_at=%s AND state='running'
                RETURNING id""",(result,*bind)).fetchone()
            if not complete: raise RuntimeError('Lease changed')
            c.execute("INSERT INTO public.native_assets(job_id,workspace_id,name,data) VALUES(%s,%s,'track.mp3',%s)",(j['id'],j['workspace_id'],data))
    except Exception:
        # Do not mutate billing or retry potentially interrupted work.
        with db() as c:
            c.execute("""UPDATE public.unified_jobs SET state='uncertain',error='Native job needs review'
                WHERE id=%s AND workspace_id=%s AND started_at=%s AND state='running'""",bind)
        raise
    progress('completed')
    return True

def main():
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
        invites=policy(os.environ)
        from app.core import db
        stopping=Event()
        for sig in (signal.SIGTERM,signal.SIGINT):
            signal.signal(sig,lambda *_:stopping.set())
        while not stopping.is_set():
            work(invites,db=db)
            stopping.wait(1)
        return 0
    except Exception:
        print('FAIL CLOSED: native instrumental worker needs review', file=sys.stderr, flush=True)
        return 1
if __name__=='__main__': sys.exit(main())
