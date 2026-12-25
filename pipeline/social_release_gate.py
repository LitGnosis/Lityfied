#!/usr/bin/env python3
"""Local, fail-closed prepublish gate for narrated social video. No external calls."""
import argparse,datetime as dt,difflib,hashlib,json,math,os,re,subprocess,sys,tempfile,unicodedata
from pathlib import Path
VERSION='lg-social-gate/v1'
PLATFORMS=('youtube','instagram','tiktok','x','facebook','threads','buffer','website','other')
# Exact already-owned local English model files, no arbitrary Hub/model name or auto fetch.
APPROVED_MODEL={'model.bin':'1a5afae06a4db91c975c9a9d78be5cc110ee4ea022ad57d55492e4550e936b2a','config.json':'14b1b421a90349bc551b881461426b561a874049cb9e4c4864f2ca384f6a7cc5','tokenizer.json':'929c5252409436dce1b38a75d1abbcb5e132d170d8e324e4e04ed915fa2d22df','vocabulary.txt':'ff77588746d3a2595d32ab5b69ffd7b95ce2441ac57533cb66fc3eb575a115cf'}
def deny_network():
 # Mandatory kernel-level process-inherited guard; not just a library offline hint.
 import ctypes,errno,socket
 if not sys.platform.startswith('linux'):raise ValueError('Network-isolated Linux QA runtime required; no external speech API fallback')
 lib=ctypes.CDLL('libseccomp.so.2',use_errno=True)
 lib.seccomp_init.argtypes=[ctypes.c_uint32];lib.seccomp_init.restype=ctypes.c_void_p
 lib.seccomp_syscall_resolve_name.argtypes=[ctypes.c_char_p];lib.seccomp_syscall_resolve_name.restype=ctypes.c_int
 lib.seccomp_rule_add.argtypes=[ctypes.c_void_p,ctypes.c_uint32,ctypes.c_int,ctypes.c_uint];lib.seccomp_rule_add.restype=ctypes.c_int
 lib.seccomp_load.argtypes=[ctypes.c_void_p];lib.seccomp_load.restype=ctypes.c_int
 lib.seccomp_release.argtypes=[ctypes.c_void_p]
 ctx=lib.seccomp_init(0x7fff0000)
 if not ctx:raise ValueError('Cannot establish offline seccomp guard')
 try:
  for n in ('socket','socketpair','connect','accept','accept4','sendto','sendmsg','sendmmsg','recvfrom','recvmsg','recvmmsg','bind','listen'):
   nr=lib.seccomp_syscall_resolve_name(n.encode())
   if nr>=0 and lib.seccomp_rule_add(ctx,0x00050000|errno.EPERM,nr,0)!=0:raise ValueError('Cannot establish offline network guard')
  if lib.seccomp_load(ctx)!=0:raise ValueError('Cannot activate offline network guard')
 finally:lib.seccomp_release(ctx)
 try:
  sock=socket.socket(socket.AF_INET,socket.SOCK_STREAM)
 except PermissionError:pass
 else:
  sock.close();raise ValueError('Network guard not effective; refuse processing')
 for k,v in {'HF_HUB_OFFLINE':'1','TRANSFORMERS_OFFLINE':'1','HF_HUB_DISABLE_TELEMETRY':'1','DO_NOT_TRACK':'1','DISABLE_TELEMETRY':'1','PYTHONDONTWRITEBYTECODE':'1'}.items():os.environ[k]=v
 return 'LINUX_SECCOMP_NETWORK_DENIED'
SCRIPT_SHA=hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
def sha(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
 return h.hexdigest()
def file(p):
 p=Path(p)
 if p.is_symlink() or not p.is_file() or p.stat().st_size<=0 or p.stat().st_size>2*1024**3:raise ValueError('Missing, symlink, empty, or oversized local artifact')
 return p.resolve()
def command(args,timeout=180,raw=False):
 r=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout)
 if r.returncode:raise ValueError(f'{Path(args[0]).name} failed ({r.returncode}): {r.stderr.decode(errors="replace")[-500:]}')
 return r if raw else r.stdout.decode('utf-8',errors='replace')
def ffprobe(p):return json.loads(command(['ffprobe','-v','error','-protocol_whitelist','file,pipe','-show_format','-show_streams','-of','json',str(p)],60))
def ff(p,*args,timeout=180,raw=False):
 return command(['ffmpeg','-hide_banner','-nostdin','-protocol_whitelist','file,pipe','-i',str(p),*map(str,args)],timeout,raw)
def tokens(s):
 s=unicodedata.normalize('NFKC',s).lower().replace('’',"'")
 s=re.sub(r'<[^>]*>|\[[^]]*\]',' ',s);return re.findall(r"[^\W_]+(?:'[^\W_]+)?",s,flags=re.UNICODE)
def sim(a,b):return difflib.SequenceMatcher(None,a,b,autojunk=False).ratio() if a and b else 0.
def best_span(needle,hay):
 if not needle or not hay:return 0.
 # Compare contiguous text with permissive OCR substitution/line break; not bag-of-words.
 n=len(needle);return max((sim(needle,hay[i:i+k]) for i in range(len(hay)) for k in range(max(1,n-2),n+3)),default=0.)
def tm(x):
 x=x.replace(',','.').split(':')
 if len(x)==2:x=['0']+x
 if len(x)!=3 or not all(re.fullmatch(r'\d+',v) for v in x[:2]) or not re.fullmatch(r'\d{2}\.\d{3}',x[2]):raise ValueError('Malformed caption timestamp')
 h,m,s=map(float,x)
 if not 0<=m<60 or not 0<=s<60:raise ValueError('Malformed caption timestamp')
 return h*3600+m*60+s
def parse_captions(p,duration):
 text=p.read_text('utf-8-sig');out=[]
 for block in re.split(r'\r?\n\s*\r?\n',text.strip()):
  ls=block.splitlines();i=next((i for i,x in enumerate(ls) if '-->' in x),None)
  if i is None:
   if any(x.strip() for x in ls) and not ls[0].startswith(('WEBVTT','NOTE','STYLE','REGION')):raise ValueError('Unexpected non-caption block')
   continue
  a,b=ls[i].split('-->');a,b=tm(a.strip()),tm(b.strip().split()[0]);txt=' '.join(ls[i+1:]).strip()
  if not tokens(txt) or a<0 or b<=a or b>duration+.25 or (out and a<out[-1]['end']-.01) or b-a>12:raise ValueError('Caption invalid, overlapping, overlong or outside final video')
  out.append({'start':a,'end':b,'text':txt})
 if not out or len(out)>5000:raise ValueError('No valid caption cues or too many')
 return out
def media_type(p):
 with p.open('rb') as f:m=f.read(32)
 ext=p.suffix.lower()
 if ext in ('.mp4','.mov','.m4v') and m[4:8]==b'ftyp':return 'video'
 if ext=='.webm' and m[:4]==b'\x1aE\xdf\xa3':return 'video'
 if ext in ('.jpg','.jpeg') and m[:3]==b'\xff\xd8\xff':return 'photo'
 if ext=='.png' and m[:8]==b'\x89PNG\r\n\x1a\n':return 'photo'
 if ext=='.webp' and m[:4]==b'RIFF' and m[8:12]==b'WEBP':return 'photo'
 raise ValueError('Mislabeled, unsupported, or unrecognized media container')
def photo(p):
 # Full image decode; animation is not an exempt photo.
 if p.stat().st_size>50*1024**2:raise ValueError('Photo too large for safe decode')
 data=p.read_bytes()
 if (p.suffix.lower()=='.png' and b'acTL' in data) or (p.suffix.lower()=='.webp' and b'ANIM' in data):raise ValueError('Animated image is NOT a photo-only exemption')
 z=json.loads(command(['ffprobe','-v','error','-protocol_whitelist','file,pipe','-count_frames','-show_streams','-of','json',str(p)],60))['streams']
 if len(z)!=1 or z[0].get('codec_type')!='video' or z[0].get('nb_read_frames')!='1':raise ValueError('Not a fully decoded single still image')
 ff(p,'-v','error','-xerror','-f','null','-',timeout=60)
 return {'width':z[0]['width'],'height':z[0]['height'],'format':z[0]['codec_name']}
def active_audio(p,duration):
 from array import array
 # Read decoded mono PCM: stereo phase-cancellation (mono downmix) is intentionally a hold.
 r=ff(p,'-v','error','-map','0:a:0','-vn','-ac','1','-ar','16000','-f','s16le','-',timeout=max(120,int(duration*2)),raw=True)
 a=array('h',r.stdout)
 if sys.byteorder!='little':a.byteswap()
 if abs(len(a)/16000-duration)>max(.75,.015*duration):raise ValueError('Audio stream does not cover the video runtime')
 window=4000;levels=[];segments=[];start=None
 for j in range(0,len(a),window):
  z=a[j:j+window];rms=math.sqrt(sum(x*x for x in z)/max(1,len(z)))/32768
  db=20*math.log10(max(rms,1e-10));active=db>=-42
  levels.append(db)
  if active and start is None:start=j/16000
  if not active and start is not None:segments.append([round(start,3),round(j/16000,3)]);start=None
 if start is not None:segments.append([round(start,3),round(len(a)/16000,3)])
 return {'active_seconds':round(sum(b-a for a,b in segments),3),'active_fraction':round(sum(b-a for a,b in segments)/duration,4),'active_segments':segments,'decoded_seconds':round(len(a)/16000,3),'sample_peak_dbfs':round(20*math.log10(max(max(map(abs,a),default=0)/32768,1e-10)),2)}
def loud(p,duration):
 r=ff(p,'-map','0:a:0','-vn','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-',timeout=max(120,int(duration*2)),raw=True)
 parts=re.findall(r'\{\s*"input_i".*?\}',r.stderr.decode(errors='replace'),re.S)
 if not parts:raise ValueError('No actual loudness measurement')
 d=json.loads(parts[-1]);vals=[float(d[x]) for x in ('input_i','input_tp','input_lra')]
 if not all(math.isfinite(v) for v in vals):raise ValueError('Silent or invalid integrated loudness/peak')
 return {'integrated_lufs':vals[0],'true_peak_dbtp':vals[1],'loudness_range_lu':vals[2]}
def model_sha(p):
 manifest={}
 for name in ('model.bin','config.json','tokenizer.json','vocabulary.txt'):
  x=p/name
  if not x.is_file():raise ValueError('Local ASR model incomplete')
  manifest[name]=sha(x)
 return manifest
def asr(p,model,dur,language):
 from faster_whisper import WhisperModel
 if not model.is_dir():raise ValueError('ASR local model missing; no network or auto-download')
 fingerprints=model_sha(model)
 if fingerprints!=APPROVED_MODEL or language!='en':raise ValueError('Local ASR model files not in exact reviewed allowlist, or language not supported. Hold for independently verified offline multilingual model; never fetch or use online speech service.')
 # Word timestamps from decoding the exact final file; not from authored text.
 m=WhisperModel(str(model.resolve()),device='cpu',compute_type='int8',cpu_threads=2,num_workers=1,local_files_only=True)
 import numpy as np
 pcm=ff(p,'-v','error','-map','0:a:0','-vn','-ac','1','-ar','16000','-f','f32le','-',timeout=max(120,int(dur*2)),raw=True).stdout
 wave=np.frombuffer(pcm,dtype='<f4').copy()
 segments,info=m.transcribe(wave,language=language,beam_size=5,vad_filter=False,word_timestamps=True,condition_on_previous_text=False,temperature=0)
 words=[];chunks=[]
 for s in segments:
  if s.no_speech_prob>.7 or s.avg_logprob<-1.2:continue
  if not s.words:continue
  chunks.append({'start':round(s.start,3),'end':round(s.end,3),'text':s.text.strip(),'no_speech_prob':round(s.no_speech_prob,4),'avg_logprob':round(s.avg_logprob,4)})
  for w in s.words:
   if w.probability>=.20 and 0<=w.start<w.end<=dur+.5:
    for t in tokens(w.word):words.append({'word':t,'start':round(w.start,3),'end':round(w.end,3),'confidence':round(w.probability,3)})
 if not words:return {'model_fingerprints':fingerprints,'words':[],'segments':[],'speech_seconds':0,'spoken_word_count':0,'transcript':''}
 # Sum detected ASR speech word intervals, merging overlaps.
 intervals=[]
 for w in words:
  a,b=w['start'],min(w['end'],dur)
  if intervals and a<=intervals[-1][1]:intervals[-1][1]=max(b,intervals[-1][1])
  else:intervals.append([a,b])
 return {'model_fingerprints':fingerprints,'words':words,'segments':chunks,'spoken_word_count':len(words),'speech_seconds':round(sum(b-a for a,b in intervals),3),'transcript':' '.join(x['text'] for x in chunks)}
def alignment(words,cues):
 expected=[t for c in cues for t in tokens(c['text'])];observed=[x['word'] for x in words]
 rows=[]
 for c in cues:
  clip=[w['word'] for w in words if w['end']>=c['start']-.75 and w['start']<=c['end']+.75]
  score=best_span(tokens(c['text']),clip)
  rows.append({'start':c['start'],'end':c['end'],'caption':c['text'],'asr_near_cue':' '.join(clip),'match':round(score,3)})
 return {'global_text_match':round(sim(expected,observed),3),'cue_match_fraction':round(sum(x['match']>=.62 for x in rows)/len(rows),3),'cues':rows}
def ocr(p,cues,lang,work,crop):
 rows=[]
 if not re.fullmatch('[a-z0-9_+]+',lang):raise ValueError('Invalid OCR languages')
 for i,c in enumerate(cues):
  hits=[]
  for fraction in (.35,.65):
   t=c['start']+(c['end']-c['start'])*fraction;f=work/f'ocr-{i}-{fraction}.png'
   filters='scale=1440:-2'
   if crop:filters='crop=iw*'+str(crop[2])+':ih*'+str(crop[3])+':iw*'+str(crop[0])+':ih*'+str(crop[1])+','+filters
   ff(p,'-v','error','-ss',f'{t:.3f}','-map','0:v:0','-frames:v','1','-vf',filters,'-threads','1','-y',f,timeout=60)
   if not f.is_file():raise ValueError('Actual caption frame unavailable')
   txt=command(['tesseract',str(f),'stdout','-l',lang,'--psm','11'],60)
   hit=best_span(tokens(c['text']),tokens(txt))
   hits.append({'time':round(t,3),'match':round(hit,3),'ocr':txt.strip()[:1000],'frame_sha256':sha(f)})
  rows.append({'caption':c['text'],'samples':hits,'passed':all(x['match']>=.65 for x in hits)})
 return {'cue_visibility_fraction':round(sum(x['passed'] for x in rows)/len(rows),3),'cues':rows}
def audit(a):
 r={'schema':VERSION,'utility_sha256':SCRIPT_SHA,'checked_at':dt.datetime.now(dt.timezone.utc).isoformat(),'platform':a.platform,'status':'BLOCKED','reasons':[],'human_audition':'NOT PERFORMED BY THIS TOOL','release_allowed':False}
 try:
  r['network_guard']=deny_network()
  p=file(a.media);r['media']={'filename':p.name,'sha256':sha(p),'bytes':p.stat().st_size};kind=media_type(p);r['media']['kind']=kind
  if kind=='photo':
   if a.type!='photo':raise ValueError('Media is a photo but video was requested')
   r['photo']=photo(p);r['status']='PHOTO_ONLY_EXEMPT';r['release_allowed']=True;return r
  if a.type=='photo':raise ValueError('Video cannot be exempted as photo')
  info=ffprobe(p);streams=info['streams'];v=[x for x in streams if x['codec_type']=='video' and not x.get('disposition',{}).get('attached_pic')];aud=[x for x in streams if x['codec_type']=='audio']
  if len(v)!=1 or len(aud)!=1:raise ValueError('Exactly one actual video and one actual audible audio stream required; no ambiguous audio tracks')
  if not any(x in info['format']['format_name'].split(',') for x in ('mov','mp4','matroska','webm')):raise ValueError('Container mismatch')
  duration=float(info['format']['duration'])
  if not math.isfinite(duration) or not 1<=duration<=7200:raise ValueError('Unknown or unsupported media duration')
  r['media'].update(duration_seconds=duration,video={'codec':v[0]['codec_name'],'width':v[0]['width'],'height':v[0]['height']},audio={'codec':aud[0]['codec_name'],'sample_rate':aud[0].get('sample_rate'),'channels':aud[0].get('channels')})
  ff(p,'-v','error','-xerror','-map','0:v:0','-map','0:a:0','-f','null','-',timeout=max(120,int(duration*3)));r['decode']='PASS'
  r['audio_levels']=loud(p,duration);r['activity']=active_audio(p,duration)
  level=r['audio_levels'];act=r['activity']
  if not -30<=level['integrated_lufs']<=-8 or level['true_peak_dbtp']>-.5 or act['active_fraction']<.20 or act['active_seconds']<.75:raise ValueError('Audio silent, inaudible, clipped, too loud, or insufficient sustained activity')
  if not a.asr_model:raise ValueError('No local speech recognition model; no speech certification')
  r['speech']=asr(p,a.asr_model,duration,a.language);speech=r['speech']
  if speech['spoken_word_count']<max(3,duration*.45) or speech['speech_seconds']<max(.65,duration*.15):raise ValueError('No convincing actual spoken narration; noise/music/tone is insufficient')
  if not a.captions:
   legacy=[]
   # The centers of up to six real ASR segments, independently OCR decoded frames. Diagnostic only.
   picks=speech['segments'][:3]+speech['segments'][-3:] if len(speech['segments'])>6 else speech['segments']
   with tempfile.TemporaryDirectory(prefix='legacy-ocr-',dir=a.report.parent) as td:
    for i,x in enumerate(picks):
     t=(x['start']+x['end'])/2;fr=Path(td)/f'{i}.png';ff(p,'-v','error','-ss',f'{t:.3f}','-map','0:v:0','-frames:v','1','-threads','1','-y',fr,timeout=60)
     if not fr.is_file():continue
     txt=command(['tesseract',str(fr),'stdout','-l',a.ocr_lang,'--psm','11'],60);legacy.append({'time':round(t,3),'asr_segment':x['text'],'ocr':txt.strip()[:1000],'match':round(best_span(tokens(x['text']),tokens(txt)),3),'frame_sha256':sha(fr)})
   r['legacy_caption_spot_checks']=legacy
   raise ValueError('Missing locked source VTT/SRT; actual speech passed, legacy OCR spot checks recorded, but full caption coverage/timing cannot be certified')
  cap=file(a.captions)
  if cap.suffix.lower() not in ('.srt','.vtt'):raise ValueError('Timed VTT or SRT required')
  r['caption_file']={'filename':cap.name,'sha256':sha(cap),'bytes':cap.stat().st_size}
  cues=parse_captions(cap,duration);r['caption_alignment']=alignment(speech['words'],cues);align=r['caption_alignment']
  if align['global_text_match']<.82 or align['cue_match_fraction']<.85:raise ValueError('Caption transcript mismatch or desynchronization')
  # For social, require actual burned captions. Sidecar alone never passes.
  with tempfile.TemporaryDirectory(prefix='lg-caption-',dir=a.report.parent) as t:
   r['caption_visual']=ocr(p,cues,a.ocr_lang,Path(t),a.crop)
  if r['caption_visual']['cue_visibility_fraction']<.85 or any(not any(x['match']>=.65 for x in row['samples']) for row in r['caption_visual']['cues']):raise ValueError('Burned captions not independently visible in the final video at expected time(s)')
  if sha(p)!=r['media']['sha256'] or sha(cap)!=r['caption_file']['sha256']:raise ValueError('Media changed during audit')
  r['status']='MACHINE_PASS_HUMAN_REVIEW_REQUIRED';r['reasons']=['Actual decode, levels, spoken ASR and timed visible captions passed. Human listening/reading on exact final file still required.'];return r
 except Exception as e:
  r['reasons'].append(str(e));return r
def authorize(a):
 report=file(a.report);r=json.loads(report.read_text())
 if r.get('network_guard')!='LINUX_SECCOMP_NETWORK_DENIED' or r.get('schema')!=VERSION or r.get('utility_sha256')!=SCRIPT_SHA or r.get('platform')!=a.platform:raise ValueError('Untrusted, incompatible or wrong-destination receipt')
 p=file(a.media)
 if r['media']['sha256']!=sha(p) or r['media']['bytes']!=p.stat().st_size:raise ValueError('Final artifact differs from audited bytes')
 if r['status']=='PHOTO_ONLY_EXEMPT' and media_type(p)=='photo' and a.type=='photo':photo(p);return 'PHOTO_ONLY_EXEMPT'
 if r['status']!='MACHINE_PASS_HUMAN_REVIEW_REQUIRED':raise ValueError('No passing machine QA receipt')
 if a.type!='video' or not a.captions or sha(file(a.captions))!=r['caption_file']['sha256']:raise ValueError('Caption source changed or absent')
 if not a.review:raise ValueError('Human audition/visual review attestation missing; DO NOT PUBLISH')
 rev=json.loads(file(a.review).read_text())
 required=('listened_entire_final_file','speech_clear_and_intelligible','captions_visible_and_in_sync_entire_file','content_and_usage_rights_approved','platform_preview_audio_enabled')
 if rev.get('report_sha256')!=sha(report) or rev.get('media_sha256')!=sha(p) or rev.get('platform')!=a.platform or not isinstance(rev.get('reviewer'),str) or not rev['reviewer'].strip() or rev['reviewer'].lower() in ('ai','dot','computer','assistant','automated') or not all(rev.get(k) is True for k in required):raise ValueError('Human review missing, unverified fields, or different exact artifact/destination')
 # Human identity cannot be authenticated by local JSON; review must originate from actual human, never self-attested by AI.
 # Do not trust a hand-written passing report: re-run the guarded audit on exact bytes before approval.
 if not a.asr_model:raise ValueError('Local model required for fresh machine corroboration at authorize time')
 fresh=audit(a)
 if fresh['status']!='MACHINE_PASS_HUMAN_REVIEW_REQUIRED':raise ValueError('Fresh prepublish machine re-audit blocked: '+'; '.join(fresh['reasons']))
 return 'APPROVED_FOR_PUBLISH_WORKFLOW (local QA only; does not grant external publishing or rights permission)'
def main():
 ap=argparse.ArgumentParser();ap.add_argument('mode',choices=['audit','authorize']);ap.add_argument('--media',type=Path,required=True);ap.add_argument('--type',choices=['video','photo'],default='video');ap.add_argument('--platform',choices=PLATFORMS,required=True);ap.add_argument('--captions',type=Path);ap.add_argument('--asr-model',type=Path);ap.add_argument('--language',default='en');ap.add_argument('--ocr-lang',default='eng');ap.add_argument('--crop',nargs=4,type=float);ap.add_argument('--report',type=Path,required=True);ap.add_argument('--review',type=Path);a=ap.parse_args()
 if a.crop and (not all(math.isfinite(x) and 0<=x<=1 for x in a.crop) or not a.crop[2]>0 or not a.crop[3]>0 or a.crop[0]+a.crop[2]>1 or a.crop[1]+a.crop[3]>1):ap.error('crop x y w h must fit within frame, normalized')
 if a.mode=='audit':
  a.report.parent.mkdir(parents=True,exist_ok=True)
  if a.report.exists() or a.report.is_symlink():ap.error('Use new receipt path; refuses overwrite of prior evidence')
  r=audit(a);a.report.write_text(json.dumps(r,ensure_ascii=False,indent=2,allow_nan=False)+'\n');print(r['status'],*r['reasons'],sep=' | ')
  # Machine pass is not authorized to publish; nonzero for everything except actual photo exemption.
  return 0 if r['status']=='PHOTO_ONLY_EXEMPT' else 3 if r['status']=='MACHINE_PASS_HUMAN_REVIEW_REQUIRED' else 2
 try:print(authorize(a));return 0
 except Exception as e:print('BLOCKED:',e,file=sys.stderr);return 2
if __name__=='__main__':sys.exit(main())
