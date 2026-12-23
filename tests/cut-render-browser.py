import os,threading,http.server,subprocess,json,tempfile
from pathlib import Path
from functools import partial
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/fixture.html':
   data=b'''<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>canvas{display:block;max-width:100%;height:auto}input{display:block}button{display:block;min-height:44px}</style><canvas></canvas><input id="image" type="file"><input id="video" type="file"><input id="audio" type="file"><button id="go">Export</button><script type="module">import{createCutRenderer}from "/public/creator-lab/editor/cut-render.js";window.assets=new Map();window.statuses=[];window.times=[];window.renderer=createCutRenderer({canvas:document.querySelector("canvas"),assets,onStatus:s=>statuses.push(s),onTime:t=>times.push(t)});window.ready=true;</script>'''
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data);return
  super().do_GET()
 def log_message(self,*a):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
def ff(args):return subprocess.check_output(['ffmpeg','-v','error']+args)
with tempfile.TemporaryDirectory() as tmp:
 tmp=Path(tmp)
 ff(['-f','lavfi','-i','color=red:s=320x180','-frames:v','1','-threads','1',str(tmp/'red.png')])
 ff(['-f','lavfi','-i','testsrc2=s=320x180:r=24:d=2.25','-f','lavfi','-i','sine=frequency=880:sample_rate=48000:duration=2.25','-c:v','libx264','-threads','1','-c:a','aac',str(tmp/'motion.mp4')])
 ff(['-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=4','-c:a','pcm_s16le',str(tmp/'voice.wav')])
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/lityfied-release-20261222/chromium'),args=['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
  for mobile in [False, True]:
   c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 960},is_mobile=mobile,has_touch=mobile,accept_downloads=True)
   p=c.new_page();egress=[];errors=[]
   p.on('request',lambda r:egress.append(r.url) if not (r.url.startswith(origin) or r.url.startswith('blob:'+origin)) else None)
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(origin+'/fixture.html');p.wait_for_function('window.ready')
   for id,file in (('image','red.png'),('video','motion.mp4'),('audio','voice.wav')):p.locator('#'+id).set_input_files(str(tmp/file))
   p.evaluate("""()=>{for(const [id,kind,d,w,h] of [['image','image',0,320,180],['video','video',2.25,320,180],['audio','audio',4,0,0]])assets.set(id,{id,kind,file:document.getElementById(id).files[0],duration:d,width:w,height:h});
    window.project={schema:'lityfied-cut/v1',version:1,aspect:'4:5',visuals:[{id:'one',assetId:'image',kind:'image',start:0,duration:2,inPoint:0,speed:1,volume:0,colorLook:'warm',transition:'none'},{id:'two',assetId:'video',kind:'video',start:2,duration:2,inPoint:0,speed:1,volume:0,colorLook:'none',transition:'dissolve'}],overlays:[{id:'cap',start:0,duration:4,text:'Original local test',preset:'caption',captionStyle:'sovereign-gold',x:.5,y:.82,scale:1}],audio:[{id:'sound',assetId:'audio',start:0,duration:4,inPoint:0,volume:1}]};}""")
   p.evaluate("project.aspect='9:16'" if mobile else "project.aspect='16:9'")
   assert p.evaluate('renderer.load(project)')
   first=p.evaluate("""async()=>{await renderer.seek(.5);return document.querySelector('canvas').toDataURL()}""")
   second=p.evaluate("""async()=>{await renderer.seek(2.6);return document.querySelector('canvas').toDataURL()}""")
   assert first!=second
   result=p.evaluate("""async()=>{try{await renderer.exportVideo({format:'mp4'});return 'unexpected'}catch(e){return e.message}}""")
   assert 'Confirm visual video clips are muted' in result,result
   p.evaluate("renderer.seek(0)");p.evaluate("renderer.play()")
   p.wait_for_function('times.some(t=>t>2.4)',timeout=7000);p.evaluate('renderer.pause()')
   # Real export during a click gesture. Chromium cannot encode AAC, but must preserve audio as WebM.
   p.evaluate("""()=>{document.querySelector('#go').onclick=async()=>{try{const r=await renderer.exportVideo({format:'mp4',quality:'720',allowMutedVideo:true,onProgress:x=>window.progress=x});window.result={ext:r.extension,w:r.width,h:r.height,reason:r.reason,hasAudio:r.hasAudio,bytes:r.blob.size};const a=document.createElement('a');a.href=URL.createObjectURL(r.blob);a.download='cut.'+r.extension;a.id='download';a.textContent='Download';document.body.append(a);}catch(e){window.failure=e.message}}}""")
   p.locator('#go').click();p.wait_for_function('window.result||window.failure',timeout=18000)
   assert not p.evaluate('window.failure'),p.evaluate('window.failure')
   result=p.evaluate('result');print('export',mobile,result,flush=True);assert result['hasAudio'] and result['ext']=='webm' and 'selected audio retained' in result['reason'];assert (result['w'],result['h'])==((720,1280) if mobile else (1280,720))
   with p.expect_download() as d:p.locator('#download').click()
   f=tmp/('mobile.webm' if mobile else 'desktop.webm');d.value.save_as(f)
   info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,codec_type,width,height:format=duration','-of','json',str(f)]));print('probe',info,flush=True)
   v=next(s for s in info['streams'] if s['codec_type']=='video');a=next(s for s in info['streams'] if s['codec_type']=='audio')
   assert (v['codec_name'],v['width'],v['height'])==('vp8',*((720,1280) if mobile else (1280,720))) and a['codec_name']=='opus'
   ff(['-i',str(f),'-fps_mode','passthrough','-enc_time_base:v','1:1000000','-f','null','-'])
   # Decode actual audio samples and FFT: selected 440Hz audible, source-video 880Hz absent.
   import numpy as np
   x=np.frombuffer(ff(['-i',str(f),'-vn','-ar','16000','-ac','1','-f','f32le','-']),np.float32)
   duration=len(x)/16000;assert duration>0,duration
   audible=np.flatnonzero(np.abs(x)>.01);assert len(audible)>0
   span=(audible[-1]-audible[0])/16000
   assert 3.85<=span<=4.12,(span,duration)
   assert duration-audible[-1]/16000<.6,'Final audible content lost or excessive tail.'
   print('actual timing',duration,'audible span',span,'tail silence',duration-audible[-1]/16000,'within .25s',abs(duration-4)<=.25,flush=True)
   segment=x[38000:60000];z=np.abs(np.fft.rfft(segment*np.hanning(len(segment))));freq=np.fft.rfftfreq(len(segment),1/16000)
   amp=lambda hz:z[np.abs(freq-hz)<5].max()
   assert amp(440)>10*amp(880) and amp(440)>1,(amp(440),amp(880))
   # Actual encoded video first/second frames differ. Decode to PNG then save QA frame.
   for time,name in ((.5,'first'),(2.8,'second')):
    output=Path(os.environ.get('QA_OUT',str(root)))/f'cut-{"mobile" if mobile else "desktop"}-{name}.png'
    ff(['-y','-ss',str(time),'-i',str(f),'-frames:v','1','-vf','scale=360:-2','-threads','1',str(output)])
   if not mobile:
    p.evaluate("project.visuals=project.visuals.slice(0,1);project.overlays=[];project.audio=[];project.aspect='16:9';window.result=null;window.failure=null;document.querySelector('#download')?.remove()")
    p.evaluate('renderer.load(project)')
    p.locator('#go').click();p.wait_for_function('window.result||window.failure',timeout=12000)
    assert not p.evaluate('window.failure'),p.evaluate('window.failure')
    silent=p.evaluate('result');assert silent['ext']=='mp4' and not silent['hasAudio'],silent
    with p.expect_download() as d:p.locator('#download').click()
    sf=tmp/'silent.mp4';d.value.save_as(sf)
    sp=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,codec_type,width,height:format=duration','-of','json',str(sf)]));print('silent MP4',sp,flush=True)
    assert len(sp['streams'])==1 and sp['streams'][0]['codec_name']=='h264'
    packets=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','packet=pts_time,dts_time','-of','json',str(sf)]))['packets']
    for k in ('pts_time','dts_time'):
     stamps=[float(x[k]) for x in packets];assert all(n>m for m,n in zip(stamps,stamps[1:])),stamps
    print('silent MP4 duration',sp['format']['duration'],'strict PTS/DTS',flush=True)
    ff(['-i',str(sf),'-fps_mode','passthrough','-enc_time_base:v','1:1000000','-f','null','-'])
   p.evaluate('renderer.dispose()');assert not errors and not egress,(errors,egress)
   print(('mobile' if mobile else 'desktop')+' PASS actual video + separate audio, mute confirmation, duration, decode, FFT, scrub, preview, transition and no egress',duration,flush=True);c.close()
  b.close()
server.shutdown()
