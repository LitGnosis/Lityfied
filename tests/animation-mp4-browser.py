import threading,http.server,subprocess,json,wave,math,struct,os,tempfile
from pathlib import Path
from functools import partial
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/fixture.html':
   data=b'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Local animation test</title><link rel="stylesheet" href="/public/ai-studio/animation.css"><main id="studio"></main><script type="module">import {initAnimation} from "/public/ai-studio/animation.js";window.studio=initAnimation(document.querySelector("#studio"));</script>'
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data);return
  super().do_GET()
 def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
def probe(path):
 j=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,width,height:format=format_name,duration,size','-of','json',str(path)]))
 subprocess.check_call(['ffmpeg','-v','error','-i',str(path),'-fps_mode','passthrough','-enc_time_base:v','1:1000000','-f','null','-'])
 if 'mp4' in j['format']['format_name']:
  packets=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','packet=pts_time,dts_time','-of','json',str(path)]))['packets']
  for kind in ['pts_time','dts_time']:
   stamps=[float(x[kind]) for x in packets]
   assert all(b>a for a,b in zip(stamps,stamps[1:])),stamps
   print('MP4 input',kind,len(stamps),'strictly monotonic',flush=True)
 return j
with tempfile.TemporaryDirectory(prefix='mp4-native-qa-') as scratch:
 scratch=Path(scratch)
 wav=scratch/'tone.wav'
 with wave.open(str(wav),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(24000)
  w.writeframes(b''.join(struct.pack('<h',int(2300*math.sin(2*math.pi*440*n/24000))) for n in range(24000)))
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/lityfied-release-20261222/chromium'),args=['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required','--renderer-process-limit=2'])
  for mobile in (False,True):
   c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 960},is_mobile=mobile,has_touch=mobile,accept_downloads=True)
   page=c.new_page(); errors=[];egress=[]
   page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:egress.append(r.url) if not (r.url.startswith(origin) or r.url.startswith('blob:'+origin)) else None)
   page.on('dialog',lambda d:d.accept());page.goto(origin+'/fixture.html');page.wait_for_function('window.studio')
   print('capabilities',page.evaluate("""()=>['video/mp4;codecs=avc1','video/mp4;codecs=avc1,mp4a.40.2','video/webm;codecs=vp8,opus'].map(x=>[x,MediaRecorder.isTypeSupported(x)])"""),flush=True)
   page.get_by_role('button',name='New blank project').click();page.get_by_label('Seconds',exact=True).fill('2');page.get_by_label('Seconds',exact=True).blur()
   page.get_by_label('Caption (optional)').fill('Original local preview.');page.get_by_label('Caption (optional)').blur()
   assert page.get_by_label('Video format').input_value()=='auto'
   page.get_by_role('button',name='Render real MP4 video').wait_for()
   rights=page.get_by_label('I confirm the selected media and text are mine to use or properly licensed for this export.')
   page.get_by_role('button',name='Render real MP4 video').click();assert 'Confirm usage rights' in page.locator('[role=status]').inner_text()
   rights.check()
   def capture(kind,name,w,h,sound,codec):
    page.get_by_role('button',name='Render real '+kind+' video').click()
    link=page.get_by_role('link',name='Download recorded '+kind);link.wait_for(timeout=18000)
    with page.expect_download() as d:link.click()
    path=scratch/(name+'.'+kind.lower());d.value.save_as(path)
    video=page.locator('.la-output video');video.evaluate('(v)=>{v.currentTime=0;return v.play()}');page.wait_for_function("document.querySelector('.la-output video').currentTime>.3");video.evaluate('(v)=>v.pause()')
    data=probe(path);print(name,data,page.locator('[role=status]').inner_text(),flush=True)
    v=next(x for x in data['streams'] if x['codec_type']=='video');a=[x for x in data['streams'] if x['codec_type']=='audio']
    assert (v['width'],v['height'],v['codec_name'])==(w,h,codec),data
    assert bool(a)==sound,data
    if sound:assert a[0]['codec_name']=='opus',data
    assert ('mp4' in data['format']['format_name'])==(kind=='MP4')
    return page.locator('[role=status]').inner_text()
   page.get_by_label('Resolution').select_option('720');capture('MP4',('phone' if mobile else 'desktop')+'-720',1280,720,False,'h264')
   page.get_by_label('Video format').select_option('mp4')
   page.get_by_label('Resolution').select_option('1080')
   status=capture('MP4',('phone' if mobile else 'desktop')+'-1080',1280 if mobile else 1920,720 if mobile else 1080,False,'h264')
   if mobile:assert '720p fallback' in status
   page.get_by_label('Optional cleared soundtrack / narration (12 MB max)').set_input_files(str(wav));page.wait_for_function("document.querySelector('[role=status]').textContent.startsWith('Audio selected:')")
   page.get_by_label('Resolution').select_option('720')
   status=capture('WebM',('phone' if mobile else 'desktop')+'-audio-fallback',1280,720,True,'vp8')
   assert 'soundtrack preserved' in status.lower()
   assert not errors and not egress,(errors,egress)
   if mobile:assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   print(('mobile' if mobile else 'desktop')+' PASS',flush=True);c.close()
  b.close()
server.shutdown()
