"""One durable job per paid operation; expired or ambiguous paid calls are not replayed."""
import json,logging,tempfile,re,shutil
from pathlib import Path
from psycopg.types.json import Jsonb
from app.core import db,env,flag
from app.billing import reverse_debit
from app.creative import Answer,moderate,ready
from app.film_providers import openai,request
from app import film_storage as storage,film_encode as enc

def schema():
    s=Answer.model_json_schema()
    def clean(x):
        if isinstance(x,dict):
            for k in ('minLength','maxLength','minimum','maximum','minItems','maxItems','default'):x.pop(k,None)
            if 'properties' in x:x['additionalProperties']=False;x['required']=list(x['properties'])
            for v in x.values():clean(v)
        elif isinstance(x,list):
            for v in x:clean(v)
    clean(s);return s

def answer(p):
    d=openai('responses',{'model':env('OPENAI_MODEL'),'store':False,'max_output_tokens':3500,'instructions':'You are a creative assistant for filmmakers and marketers. Follow the requested mode. Write helpful answers, original hooks, scripts, captions and practical shot lists; do not fabricate trend data, endorsements, claims or authorizations. Return empty strings/lists for irrelevant fields. Never claim to have generated actual media. For a storyboard supply at most 12 shots with integer seconds, scene, lens, movement and action.','input':json.dumps(p),'text':{'format':{'type':'json_schema','name':'creative_answer','strict':True,'schema':schema()}}})
    if d.get('status')!='completed':raise RuntimeError('Incomplete assistant output')
    text=''.join(x.get('text','') for item in d.get('output',[]) for x in item.get('content',[]) if x.get('type')=='output_text')
    out=Answer.model_validate_json(text).model_dump()
    moderate(json.dumps(out))
    return out

def speech(text,approved_voice=None):
    # Operator-selected licensed stock voice only. No customer-supplied voice IDs or cloning.
    voice=approved_voice or env('CREATIVE_STOCK_VOICE_ID')
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,100}',voice):raise ValueError('Stock voice unavailable')
    r=request('POST','https://api.elevenlabs.io/v1/text-to-speech/'+voice,{'xi-api-key':env('ELEVENLABS_API_KEY')},params={'output_format':'mp3_44100_128'},json={'text':text,'model_id':'eleven_multilingual_v2'})
    if not r.content or len(r.content)>30_000_000:raise ValueError('Invalid narration')
    return r.content

def promo(j,folder,out):
    p=j['payload'];clips=[];duration=0.0
    for i,t in enumerate(p['clips']):
        with db() as c:r=c.execute("SELECT output_key FROM films WHERE id=%s AND workspace_id=%s AND state='complete'",(t['film_id'],j['workspace_id'])).fetchone()
        if not r:raise ValueError('Clip unavailable')
        src=folder/f'source{i}.mp4';dst=folder/f'part{i:03}.mp4';storage.download(r['output_key'],src)
        seconds=t['end']-t['start'];duration+=seconds
        # Center crop to vertical, preserving native sound.
        enc.run(['ffmpeg','-nostdin','-v','error','-y','-ss',str(t['start']),'-i',str(src),'-t',str(seconds),'-vf','scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1,fps=24','-map','0:v:0','-map','0:a:0','-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-ac','2','-threads','2',str(dst)])
        clips.append(dst)
    joined=folder/'joined.mp4';enc.concat(folder,clips,joined,duration)
    args=['ffmpeg','-nostdin','-v','error','-y','-i',str(joined)]
    filters=[];audio=['[0:a]'];idx=1
    if p['narration']:
        narr=folder/'voice.mp3';narr.write_bytes(speech(p['narration']))
        if float(enc.probe(narr)['format']['duration'])>duration+.1:raise ValueError('Narration exceeds selected timeline; operator review required')
        args+=['-i',str(narr)];filters+=['[0:a]volume=0.25[base]',f'[{idx}:a]apad[voice]'];audio=['[base]','[voice]'];idx+=1
    if p['music']:
        music=folder/'music.mp3';storage.download(env('CREATIVE_LICENSED_MUSIC_KEY'),music)
        args+=['-stream_loop','-1','-i',str(music)];filters+=[f'[{idx}:a]volume=0.12[music]'];audio+=['[music]']
    if len(audio)>1:filters+=[''.join(audio)+f'amix=inputs={len(audio)}:duration=first:normalize=0,alimiter=limit=0.95[aout]']
    # Burn a literal caption using textfile, not interpolated filter text.
    if p['caption']:
        caption=folder/'caption.txt';caption.write_text(p['caption'])
        filters+=[f"[0:v]drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:textfile={caption}:expansion=none:fontcolor=white:fontsize=32:box=1:boxcolor=black@0.65:boxborderw=12:x=(w-text_w)/2:y=h*0.82[vout]"]
    if filters:args+=['-filter_complex',';'.join(filters)]
    args+=['-map','[vout]' if p['caption'] else '0:v:0','-map','[aout]' if len(audio)>1 else '0:a:0','-t',str(duration),'-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-ac','2','-threads','2','-movflags','+faststart',str(out)]
    enc.run(args);enc.check(out,duration)
    return {'title':p['title'],'seconds':round(duration,2),'format':'vertical 720x1280 MP4'}

def work_one():
    if not flag('CREATIVE_ENABLED'):return False
    with db() as c:
        c.execute("UPDATE creative_jobs SET state='uncertain' WHERE state='running' AND started_at<now()-interval '30 minutes'")
        j=c.execute("""WITH next AS (SELECT id FROM creative_jobs WHERE state='queued' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
        UPDATE creative_jobs j SET state='running',started_at=now() FROM next WHERE j.id=next.id RETURNING j.*""").fetchone()
    if not j:return False
    try:
        # No paid work is sent until flags, billing hold and text moderation are checked.
        ready(j['kind'])
        with db() as c:hold=c.execute('SELECT billing_hold FROM workspaces WHERE id=%s',(j['workspace_id'],)).fetchone()['billing_hold']
        if hold:raise ValueError('Billing hold')
        p=j['payload'];moderate(json.dumps(p,ensure_ascii=False))
    except Exception:
        with db() as c:
            c.execute("UPDATE creative_jobs SET state='failed' WHERE id=%s AND state='running'",(j['id'],))
            reverse_debit(c,j['workspace_id'],'creative:'+str(j['id']),cinema=True)
        return True
    try:
        output=None;kind=j['kind'];key=f"creative/{j['workspace_id']}/{j['id']}"
        if kind=='assistant':result=answer(p)
        elif kind=='chapter':
            output=key+'/chapter.mp3';storage.put_bytes(output,speech(p['text']),'audio/mpeg');result={'title':p['title'],'characters':len(p['text']),'format':'MP3'}
        else:
            output=key+'/promo.mp4'
            with tempfile.TemporaryDirectory() as d:
                folder=Path(d);out=folder/'promo.mp4';result=promo(j,folder,out);storage.upload(output,out)
        with db() as c:c.execute("UPDATE creative_jobs SET state='complete',result=%s,output_key=%s,completed_at=now() WHERE id=%s AND state='running'",(Jsonb(result),output,j['id']))
    except Exception as exc:
        # Provider may already have billed; never automatically resubmit.
        with db() as c:c.execute("UPDATE creative_jobs SET state='uncertain' WHERE id=%s AND state='running'",(j['id'],))
        logging.warning('Creative job %s needs reconciliation: %s',j['id'],type(exc).__name__)
    return True
