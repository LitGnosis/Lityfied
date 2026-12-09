"""Crash-aware, checkpointed film consumer. Redis is a wake signal, not the ledger."""
import logging,time,shutil,tempfile,os
from pathlib import Path
from datetime import datetime,timezone
import psycopg
from psycopg.types.json import Jsonb
from app.core import db,env,flag,enqueue
from app.queue_signal import wait
from app import film_storage as storage,film_providers as provider,film_encode as encode
from app.billing import reverse_debit
from app.continuity import reference_ordinals
from app.director_styles import snapshot
logging.basicConfig(level=logging.INFO)


def update(film,shot,stage,**fields):
    allowed={'plan','runway_task','poll_started'}
    if set(fields)-allowed: raise ValueError('Invalid field')
    sets=['stage=%s']+[k+'=%s' for k in fields]
    values=[stage]+list(fields.values())+[film['id'],shot['ordinal']]
    with db() as c:
        c.execute('UPDATE film_shots SET '+','.join(sets)+' WHERE film_id=%s AND ordinal=%s',values)
        c.execute('UPDATE films SET attempts=0,error=NULL,next_at=now() WHERE id=%s',(film['id'],))


def postpone(film,seconds):
    with db() as c: c.execute("UPDATE films SET next_at=now()+%s*interval '1 second' WHERE id=%s",(seconds,film['id']))


def review(film,reason):
    with db() as c: c.execute("UPDATE films SET state='uncertain',error=%s WHERE id=%s",(reason,film['id']))


def fail(film,reason):
    with db() as c:
        c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(film['workspace_id'],))
        row=c.execute("UPDATE films SET state='failed',error=%s WHERE id=%s AND workspace_id=%s AND state='running' RETURNING id",(reason,film['id'],film['workspace_id'])).fetchone()
        if row:reverse_debit(c,film['workspace_id'],'film:'+str(film['id']),cinema=film['engine']!='legacy_runway')


def paid(film,shot,stage,fn):
    # Commit intent before the external paid call. A crash after this point cannot blindly resubmit.
    update(film,shot,stage+'_calling')
    return fn()


def step(film,shot):
    n=shot['ordinal']; stage=shot['stage']; mode=film['engine']; native=mode=='heygen' or (mode=='custom' and env('VIDEO_PROVIDER_NATIVE_AUDIO','true').lower()=='true')
    ik=storage.key(film,n,'image.jpg'); vk=storage.key(film,n,'raw.mp4'); ak=storage.key(film,n,'voice.mp3'); ck=storage.key(film,n,'shot.mp4')
    if stage.endswith('_calling'):
        if stage=='image_calling' and storage.exists(ik): update(film,shot,'video');return
        if stage=='voice_calling' and storage.exists(ak): update(film,shot,'encode');return
        review(film,'Paid provider outcome unknown: '+stage);return
    if stage=='plan':
        if n==0 and mode in provider.FAL_ENDPOINTS: provider.check_fal_price(mode)
        if n>0:
            with db() as c:
                prev=c.execute('SELECT plan FROM film_shots WHERE film_id=%s AND ordinal=%s',(film['id'],n-1)).fetchone()
            shot['previous_plan']=(prev or {}).get('plan')
        p=paid(film,shot,'plan',lambda:provider.plan(film,shot))
        update(film,shot,'image',plan=Jsonb(p));return
    if stage=='image':
        if not storage.exists(ik):
            raw=paid(film,shot,'image',lambda:provider.image(film,shot))
            storage.put_bytes(ik,raw,'image/jpeg')
        update(film,shot,'video');return
    if stage=='video':
        # Private, time-limited object link; Runway fetches it as input.
        url=storage.client().generate_presigned_url('get_object',Params={'Bucket':storage.bucket(),'Key':ik},ExpiresIn=3600)
        if mode in ('heygen','custom') and flag('FILM_REFERENCE_VIDEO_ENABLED'):
            with db() as c:
                previous=c.execute("SELECT ordinal,scene_no,cast_names,location_names FROM film_shots WHERE film_id=%s AND ordinal<%s AND stage='done' ORDER BY ordinal",(film['id'],n)).fetchall()
            keys=[storage.key(film,i,'image.jpg') for i in reference_ordinals(shot,previous)]
            shot['reference_urls']=[storage.client().generate_presigned_url('get_object',Params={'Bucket':storage.bucket(),'Key':k},ExpiresIn=3600) for k in keys if storage.exists(k)]
        if mode in provider.FAL_ENDPOINTS:
            provider.check_fal_price(mode,provider.HEYGEN_REFERENCE if shot.get('reference_urls') else None)
        task=paid(film,shot,'video',lambda:provider.video_submit(mode,url,shot))
        update(film,shot,'poll',runway_task=task,poll_started=datetime.now(timezone.utc));return
    if stage=='poll':
        if storage.exists(vk): update(film,shot,'encode' if native else 'voice');return
        if (datetime.now(timezone.utc)-shot['poll_started']).total_seconds()>7200: review(film,'Provider task polling deadline exceeded');return
        p=provider.video_status(mode,shot['runway_task']); status=p['status']
        if status in ('FAILED','CANCELLED','CANCELED'):
            fail(film,'Video provider confirmed failure; reserved customer credits returned');return
        if status!='SUCCEEDED': postpone(film,15);return
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'raw.mp4';provider.fetch_video(p['output'][0],path,mode);storage.upload(vk,path)
        update(film,shot,'encode' if native else 'voice');return
    if stage=='voice':
        if not storage.exists(ak): storage.put_bytes(ak,paid(film,shot,'voice',lambda:provider.voice(shot)),'audio/mpeg')
        update(film,shot,'encode');return
    if stage=='encode':
        if not storage.exists(ck):
            with tempfile.TemporaryDirectory() as tmp:
                v=Path(tmp)/'raw.mp4';a=Path(tmp)/'voice.mp3';o=Path(tmp)/'shot.mp4'
                storage.download(vk,v)
                if native: encode.normalize_native(v,o,shot['duration_seconds'])
                else:
                    storage.download(ak,a);encode.normalize_with_voice(v,a,o,shot['duration_seconds'])
                storage.upload(ck,o)
        update(film,shot,'done');return
    raise RuntimeError('Unrecognized stage')


def complete(film):
    k=storage.key(film,9999,'final.mp4')
    if not storage.exists(k):
        with tempfile.TemporaryDirectory(dir=env('FILM_TMP_DIR') or None) as tmp:
            folder=Path(tmp);paths=[]
            # Bounded local disk requirement, with room for source clips and output.
            total=sum(storage.client().head_object(Bucket=storage.bucket(),Key=storage.key(film,i,'shot.mp4'))['ContentLength'] for i in range(film['shot_count']))
            if shutil.disk_usage(folder).free<2*total+256*1024**2: raise RuntimeError('Insufficient scratch disk')
            for i in range(film['shot_count']):
                p=folder/f'{i:04d}.mp4';storage.download(storage.key(film,i,'shot.mp4'),p);paths.append(p)
            out=folder/'final.mp4';encode.concat(folder,paths,out,film['duration_seconds']);storage.upload(k,out)
    with db() as c:
        row=c.execute("UPDATE films SET state='complete',output_key=%s,completed_at=now(),error=NULL WHERE id=%s AND state='running' RETURNING id",(k,film['id'])).fetchone()
        if not row: return
        wid=film['workspace_id'];fid=str(film['id'])
        enqueue(c,wid,'render_email',{'film_id':fid},fid+':render_email')
        from app.social_publish import queue
        queue(c,wid,'film',fid)
        hook_sql='SELECT id FROM webhooks WHERE workspace_id=%s AND active'+(' AND page_id IS NULL' if flag('LEADDESK_PHASE1_ENABLED') else '')
        for h in c.execute(hook_sql,(wid,)).fetchall():
            enqueue(c,wid,'render_webhook',{'film_id':fid,'hook_id':str(h['id'])},fid+':render_hook:'+str(h['id']))


def work(fid):
    # One session advisory lock per film across workers; released on disconnect.
    with psycopg.connect(env('DATABASE_URL'),autocommit=True) as lock:
        if not lock.execute('SELECT pg_try_advisory_lock(hashtextextended(%s,0))',(str(fid),)).fetchone()[0]: return False
        with db() as c:
            film=c.execute("UPDATE films SET state='running' WHERE id=%s AND state IN ('queued','running') AND NOT director_paused AND next_at<=now() RETURNING *",(fid,)).fetchone()
            if not film:return False
            shot=c.execute("SELECT * FROM film_shots WHERE film_id=%s AND stage<>'done' ORDER BY ordinal LIMIT 1",(fid,)).fetchone()
            hold=c.execute('SELECT billing_hold FROM workspaces WHERE id=%s',(film['workspace_id'],)).fetchone()['billing_hold']
            if shot and shot['stage']=='plan' and shot['director_snapshot'] is None and not hold:
                commands=c.execute("SELECT revision,scene_no,instruction,visual_style FROM film_director_commands WHERE film_id=%s AND action='note' ORDER BY revision",(fid,)).fetchall()
                shot['director_snapshot']=snapshot(film['style'],shot['scene_no'],commands)
                c.execute('UPDATE film_shots SET director_snapshot=%s WHERE film_id=%s AND ordinal=%s',(Jsonb(shot['director_snapshot']),fid,shot['ordinal']))
            if shot and shot.get('director_snapshot'):
                film['style']=shot['director_snapshot']['style']
        if hold: review(film,'Billing hold');return True
        if film['engine']!='custom' and not flag('LEGACY_MEDIA_PROVIDERS_ENABLED'):
            review(film,'Historical provider job paused; operator review required');return True
        if film['engine']!='legacy_runway':
            from app.cinema_economics import estimate
            if estimate(film['duration_seconds'],film['engine'])['estimated_cost_cents']>film['estimated_cost_cents']:
                review(film,'Estimated cost changed after reservation');return True
        try:
            if shot: step(film,shot)
            else: complete(film)
        except Exception as exc:
            # Calling stages are ambiguous even if a provider response was received but not checkpointed.
            with db() as c:
                current=c.execute('SELECT stage FROM film_shots WHERE film_id=%s AND ordinal=%s',(fid,shot['ordinal'])).fetchone() if shot else None
                attempts=c.execute('UPDATE films SET attempts=attempts+1 WHERE id=%s RETURNING attempts',(fid,)).fetchone()['attempts']
            if current and current['stage'].endswith('_calling'): review(film,'Paid provider outcome unknown: '+current['stage'])
            elif attempts>=5 or isinstance(exc,provider.Terminal): review(film,'Render requires review: '+type(exc).__name__)
            else: postpone(film,min(300,2**attempts*5))
            logging.warning('Film %s stage failure: %s',fid,type(exc).__name__)
        return True


def run():
    if not all(shutil.which(x) for x in ('ffmpeg','ffprobe')): raise RuntimeError('FFmpeg missing')
    from threading import Thread
    from app.live_verify import run as verify_loop
    Thread(target=verify_loop,name='live-verify',daemon=True).start()
    from app.advanced_media_worker import run as advanced_loop
    Thread(target=advanced_loop,name='advanced-media',daemon=True).start()
    if flag('LEGACY_MEDIA_PROVIDERS_ENABLED') and flag('ADOBE_FIREFLY_ENABLED'):
        from app.firefly import run as firefly_loop
        Thread(target=firefly_loop,name='firefly',daemon=True).start()
    while True:
        try:
            from app.creative_worker import work_one
            creative_done=work_one()
            from app.unified_worker import work_one as unified_work
            unified_done=unified_work()
            creative_done=creative_done or unified_done
            if not flag('FILM_ENABLED'):
                if not creative_done: wait('media')
                continue
            with db() as c: rows=c.execute("SELECT id FROM films WHERE state IN ('queued','running') AND NOT director_paused AND next_at<=now() ORDER BY next_at,created_at LIMIT 32").fetchall()
            if not any(work(r['id']) for r in rows) and not creative_done: wait('media')
        except Exception as exc: logging.error('Media loop: %s',type(exc).__name__);time.sleep(5)

if __name__=='__main__':
    from app.startup import migrate
    migrate()
    run()
