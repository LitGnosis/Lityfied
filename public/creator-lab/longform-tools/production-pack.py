#!/usr/bin/env python3
"""Validate a local storyboard and export independent editorial assets. No network."""
import argparse, csv, json, math, re, shutil, sys, wave
from pathlib import Path
from decimal import Decimal, ROUND_HALF_UP

LANGS = ('en','es','pt','fr','hi','ar')
STYLES = ('3d-cartoon','anime','motion-comic','documentary','2d_cartoon','3d_cinematic','photorealistic')
FPS = 24
MAX_FRAMES = 24*60*60*2
def sec_frame(value):
    n = Decimal(str(value))
    if not n.is_finite() or n < 0: raise ValueError('invalid time')
    return int((n*FPS).quantize(Decimal('1'),rounding=ROUND_HALF_UP))
def text(value, max_len=2000):
    if not isinstance(value,str) or len(value)>max_len or any(ord(x)<32 and x not in '\n\t' for x in value):
        raise ValueError('invalid text')
    return value
def validate_id(value):
    if not isinstance(value,str) or not re.fullmatch('[A-Za-z0-9_-]{1,96}',value):
        raise ValueError('invalid shot ID')
    return value
def check_private_output(path):
    if path.is_symlink() or any(q.is_symlink() for q in path.parents): raise ValueError('symlink outputs forbidden')
    if set(path.resolve().parts)&{'public','static','.git','node_modules'}: raise ValueError('choose private output outside public/static/repository')
    if any(((q/'.git').is_file() or (q/'.git'/'HEAD').is_file()) for q in path.resolve().parents): raise ValueError('choose private output outside repository')
def path_in(root,name,exts):
    if not isinstance(name,str) or '\\' in name or ':' in name or Path(name).is_absolute() or '..' in Path(name).parts:
        raise ValueError('asset must have a local relative path')
    q=root/name
    if q.is_symlink() or any(x.is_symlink() for x in q.parents): raise ValueError('symlink assets forbidden')
    p = q.resolve(strict=True)
    if not p.is_relative_to(root) or not p.is_file() or p.suffix.lower() not in exts:
        raise ValueError('unsupported asset')
    if p.stat().st_size > 256*1024*1024: raise ValueError('asset too large')
    return p
def frame_int(v):
    if type(v) is not int or v < 0 or v>MAX_FRAMES: raise ValueError('invalid frame')
    return v
def timing(v, fps=FPS):
    # 24fps non-drop-frame.
    f = int(v)
    return f'{f//(fps*3600):02d}:{f//(fps*60)%60:02d}:{f//fps%60:02d}:{f%fps:02d}'
def cue_time(f):
    ms=round(f*1000/FPS)
    return f'{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d},{ms%1000:03d}'
def csv_safe(v):
    s=str(v)
    return ("'"+s) if s.startswith(('=','+','-','@','\t','\r')) else s
def normalise(data, style):
    if not isinstance(data,dict) or style not in STYLES or data.get('fps',FPS)!=FPS: raise ValueError('expected object, supported style and 24fps')
    raw=data.get('shots'); acts=[]
    if data.get('schema')=='lityfied-screenplay-manifest':
        if data.get('version')!=2: raise ValueError('unsupported screenplay manifest version')
        scenes=data.get('scenes')
        if not isinstance(scenes,list) or not scenes: raise ValueError('screenplay scenes missing')
        raw=[]
        for scene in scenes:
            if not isinstance(scene,dict): raise ValueError('invalid screenplay scene')
            heading=text(scene['heading'],250)
            slots=scene.get('shotSlots')
            if not isinstance(slots,list) or not slots: raise ValueError('shot slots missing')
            for slot in slots:
                a=Decimal(str(slot['startSeconds'])); b=a+Decimal(str(slot['durationSeconds']))
                raw.append({'id':validate_id(slot['id']),'start_frame':sec_frame(a),'end_frame':sec_frame(b),
                    'action':heading + ' — Editorial slot. Add approved artwork and timed dialogue.',
                    'camera':text(slot.get('cameraAngle') or 'Unproduced; no camera movement inferred',1000),
                    'planning':{k:slot[k] for k in ('cameraAngle','characterIds','dialogueText','emotionTag','sfxCue','visualStyle') if k in slot}})
        if sec_frame(data['targetSeconds'])!=raw[-1]['end_frame']: raise ValueError('target duration differs from slots')
        acts=data.get('acts',[])
        if acts and not all(isinstance(act,dict) and 'shotIds' in act for act in acts): raise ValueError('explicit act shotIds required')
        if acts:
            actual=[sid for act in acts for sid in act['shotIds']]
            if actual!=[s['id'] for s in raw]: raise ValueError('act slots do not match scene slots')
    if raw is None and 'timing' in data: # documented legacy cue-only manifest, NOT original shot cuts
        timings=data['timing']
        if not isinstance(timings,list) or not timings or not all(isinstance(c,dict) for c in timings): raise ValueError('invalid cue timeline')
        last=0; raw=[]
        for i,c in enumerate(timings):
            a,b=sec_frame(c['start']),sec_frame(c['end'])
            cut=sec_frame(timings[i+1]['start']) if i+1<len(timings) else sec_frame(data['duration'])
            if a<last or b<=a or b>cut: raise ValueError('overlapping legacy cues')
            raw.append({'id':f'cue-{i+1:03d}', 'start_frame':last,'end_frame':cut,
                        'action':'Cue-aligned proxy; original shot cuts not known',
                        'captions':{'en':[{'start_frame':a,'end_frame':b,'text':c['text']}]}})
            last=cut
    if not isinstance(raw,list) or not 1<=len(raw)<=10000: raise ValueError('shots required; max 10,000')
    last=0; ids=set(); shots=[]
    for s in raw:
        if not isinstance(s,dict): raise ValueError('invalid shot')
        a,b=frame_int(s['start_frame']),frame_int(s['end_frame'])
        sid=validate_id(s.get('id',f'shot-{len(shots)+1:03d}'))
        if a!=last or b<=a or sid in ids: raise ValueError('shots must be contiguous, positive, uniquely named')
        ids.add(sid);last=b; cap=s.get('captions',{})
        if not isinstance(cap,dict) or set(cap)-set(LANGS): raise ValueError('unsupported caption language')
        out={}
        for lang, cues in cap.items():
            if isinstance(cues,str): cues=[{'start_frame':a,'end_frame':b,'text':cues}]
            if not isinstance(cues,list): raise ValueError('invalid cue list')
            prev=a; out[lang]=[]
            for cue in cues:
                x,y=frame_int(cue['start_frame']),frame_int(cue['end_frame'])
                val=text(cue['text']).strip()
                if x<prev or y<=x or y>b or not val or '-->' in val or '\n\n' in val: raise ValueError('invalid overlapping cue')
                prev=y;out[lang].append({'start_frame':x,'end_frame':y,'text':val})
        if 'dialogue' in s and 'en' not in out:
            val=text(s['dialogue']).strip()
            if val:out['en']=[{'start_frame':a,'end_frame':b,'text':val}]
        shot=dict(id=sid,start_frame=a,end_frame=b,action=text(s.get('action',''),1000),camera=text(s.get('camera',''),1000),captions=out)
        if 'image' in s: shot['image']=s['image']
        if 'planning' in s: shot['planning']=s['planning']
        shots.append(shot)
    aud=data.get('audio',{})
    if not isinstance(aud,dict) or set(aud)-set(LANGS): raise ValueError('invalid audio mapping')
    return {'schema':'lityfied-storyboard-v1','title':text(data.get('title','Untitled storyboard'),120),'fps':FPS,'style':style,'duration_frames':last,'shots':shots,'audio':aud,'acts':[{'id':validate_id(a['id']),'shotIds':a['shotIds']} for a in acts]}
def make_pack(source,dest,style):
    source=source.resolve(strict=True)
    if not source.is_file() or source.stat().st_size>10*1024*1024: raise ValueError('manifest too large')
    root=source.parent.resolve()
    data=json.loads(source.read_text('utf-8'))
    plan=normalise(data,style)
    pending=[]
    for s in plan['shots']:
        if 'image' in s:
            p=path_in(root,s['image'],{'.png','.jpg','.jpeg'})
            destname='assets/'+s['id']+p.suffix.lower()
            pending.append((p,destname));s['image']=destname
    for lang,p in list(plan['audio'].items()):
        p=path_in(root,p,{'.wav'})
        with wave.open(str(p),'rb') as w:
            if w.getcomptype()!='NONE' or w.getnchannels() not in (1,2) or w.getsampwidth() not in (2,3,4) or w.getframerate() not in (24000,44100,48000):
                raise ValueError('audio must be PCM mono/stereo WAV at 24/44.1/48kHz')
            if abs(w.getnframes()/w.getframerate()-plan['duration_frames']/FPS)>1/FPS:
                raise ValueError('audio must be conformed to full timeline, within one frame')
        destname='assets/voice-'+lang+'.wav';pending.append((p,destname));plan['audio'][lang]=destname
    if sum(p.stat().st_size for p,_ in pending)>1024*1024*1024: raise ValueError('copy budget exceeded')
    check_private_output(dest)
    dest.mkdir(parents=False,exist_ok=False)
    (dest/'assets').mkdir()
    for src,target in pending: shutil.copyfile(src,dest/target)
    (dest/'plan.json').write_text(json.dumps(plan,ensure_ascii=False,indent=2),'utf-8')
    with (dest/'timeline.csv').open('w',encoding='utf-8',newline='') as f:
        w=csv.writer(f);w.writerow(('shot','in_frame_0','out_frame_exclusive','record_in_24fps','record_out_24fps','duration_frames','action','camera','asset'))
        for s in plan['shots']:
            a,b=s['start_frame'],s['end_frame']
            w.writerow([csv_safe(v) for v in (s['id'],a,b,timing(a),timing(b),b-a,s['action'],s['camera'],s.get('image','PROXY CARD'))])
    if plan['acts']:
        assembly={'schema':'lityfied-longform/v1','width':1920,'height':1080,'fps':24,'expected_total_frames':plan['duration_frames'],'acts':[]}
        if plan['duration_frames']%FPS==0: assembly['expected_total_seconds']=plan['duration_frames']//FPS
        byid={s['id']:s for s in plan['shots']}; edits=[]
        with (dest/'expected-assembly-clips.csv').open('w',newline='',encoding='utf-8') as f:
            w=csv.writer(f);w.writerow(('expected_relative_path','source_shot_id','exact_duration_frames','status'))
            for i,act in enumerate(plan['acts'],1):
                aid=f'act-{i:03d}'; clips=[]
                for j,sid in enumerate(act['shotIds'],1):
                    name=f'{aid}/shot-{j:04d}.mp4'
                    shot=byid[sid]
                    frames=shot['end_frame']-shot['start_frame'];clip={'file':name,'expected_frames':frames}
                    if frames%FPS==0: clip['expected_seconds']=frames//FPS
                    clips.append(clip)
                    edits.append((name,shot['start_frame'],frames))
                    w.writerow([name,csv_safe(sid),shot['end_frame']-shot['start_frame'],'NOT RENDERED'])
                assembly['acts'].append({'id':aid,'clips':clips})
        (dest/'assembly-template.json').write_text(json.dumps(assembly,indent=2),'utf-8')
        # CMX 3600-style 24 fps cut-only EDL: source names are planned paths,
        # record code starts at 01h00m00s; no fabricated media, motion or dubbing.
        # Chunk at 999 events to stay within conventional EDL event numbering.
        for offset in range(0,len(edits),999):
            lines=['TITLE: LITYFIED PLANNED CUT '+str(offset//999+1),'FCM: NON-DROP FRAME','']
            for index,(name,start,duration) in enumerate(edits[offset:offset+999],1):
                reel=f'{offset+index:08d}'
                rec=FPS*3600+start
                lines.append(f'{index:03d}  {reel} V     C        {timing(0)} {timing(duration)} {timing(rec)} {timing(rec+duration)}')
                lines.append('* FROM CLIP NAME: '+name)
                lines.append('')
            (dest/f'planned-cut-{offset//999+1:03d}.edl').write_text('\n'.join(lines),'ascii')
    status={}
    for lang in LANGS:
        cues=[c for s in plan['shots'] for c in s['captions'].get(lang,[])]
        srt='\n\n'.join(f'{i+1}\n{cue_time(c["start_frame"])} --> {cue_time(c["end_frame"])}\n{c["text"]}' for i,c in enumerate(cues))
        if cues: (dest/f'captions-{lang}.srt').write_text(srt+'\n','utf-8')
        status[lang]={'subtitle_file':f'captions-{lang}.srt' if cues else None,'cue_count':len(cues),'audio_file':plan['audio'].get(lang), 'status':'provided assets; review required' if cues or lang in plan['audio'] else 'missing, not generated'}
    (dest/'language-status.json').write_text(json.dumps(status,indent=2),'utf-8')
    return plan
if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('manifest',type=Path);ap.add_argument('output',type=Path);ap.add_argument('--style',choices=STYLES,required=True)
    a=ap.parse_args()
    try: p=make_pack(a.manifest,a.output,a.style); print(f"Prepared {len(p['shots'])} shots, {p['duration_frames']} frames")
    except (ValueError,OSError,KeyError,TypeError,ArithmeticError,wave.Error) as e: ap.exit(2,f'Validation failed: {e}\n')

