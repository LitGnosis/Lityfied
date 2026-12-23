from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
from tempfile import TemporaryDirectory
import wave, math, struct, os, subprocess, json
class H(SimpleHTTPRequestHandler):
 def end_headers(self):
  page=self.path=='/record-offer/index.html'
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; media-src blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  self.send_header('Permissions-Policy',('microphone=(self)' if page else 'microphone=()')+', camera=(), geolocation=(), payment=()')
  self.send_header('Cache-Control','no-store')
  super().end_headers()
 def log_message(self,*a):pass
root=Path(__file__).resolve().parents[1]/'public'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)));Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
def wait(page,expr):
 for _ in range(100):
  if page.evaluate(expr):return
  page.wait_for_timeout(100)
 raise AssertionError(f"{expr}: {page.locator('#status').inner_text()}")
with TemporaryDirectory() as temp, sync_playwright() as p:
 fixture=Path(temp)/'fake.wav'
 with wave.open(str(fixture),'wb') as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(48000);w.writeframes(b''.join(struct.pack('<h',int(2500*math.sin(2*math.pi*440*i/48000))) for i in range(48000*4)))
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+str(fixture)])
 for width,auto in [(1440,True),(390,False)]:
  page=b.new_page(viewport={'width':width,'height':900},accept_downloads=True)
  requests=[];errors=[];page.on('request',lambda r:requests.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script("""(()=>{const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.testTracks=[];window.captureCount=0;navigator.mediaDevices.getUserMedia=async (...args)=>{captureCount++;const s=await original(...args);testTracks=s.getTracks();return s};})()""")
  res=page.goto(origin+'/record-offer/index.html');assert 'microphone=(self)' in res.headers['permissions-policy'];assert "connect-src 'none'" in res.headers['content-security-policy'];assert page.locator('#start').is_disabled();assert page.evaluate('captureCount===0')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.locator('#consent').check();page.locator('#start').click();wait(page,"captureCount===1 && testTracks.length===1 && testTracks[0].readyState==='live'")
  if not auto:
   page.wait_for_timeout(1800);page.locator('#stop').click()
  page.locator('#download').wait_for(state='visible',timeout=20000)
  assert page.evaluate("testTracks.every(t=>t.readyState==='ended')")
  with page.expect_download() as d:page.locator('#download').click()
  file=d.value.path()
  data=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_packets','-select_streams','a','-of','json',str(file)]))
  pts=[float(x['pts_time'])+float(x.get('duration_time','0')) for x in data['packets'] if 'pts_time' in x]
  duration=max(pts)-min(float(x['pts_time']) for x in data['packets'] if 'pts_time' in x)
  assert (14.5<=duration<=15.5 if auto else 1<=duration<=3),duration
  subprocess.check_call(['ffmpeg','-v','error','-i',str(file),'-f','null','-'])
  assert not errors,errors;assert all(u.startswith(origin) or u.startswith('blob:'+origin) for u in requests),requests
  assert page.evaluate("localStorage.length===0&&sessionStorage.length===0")
  page.locator('#reset').click();assert page.locator('#download').is_hidden()
  page.locator('#start').click();wait(page,"captureCount===2 && testTracks[0].readyState==='live'")
  page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide'))")
  assert page.evaluate("testTracks.every(t=>t.readyState==='ended')");assert page.locator('#download').is_hidden()
  print('PASS',width,'actual fake mic duration',round(duration,3),'seconds, decoded, no external requests/storage, pagehide cleanup',flush=True)
  page.close()
 denied=b.new_page();denied.add_init_script("navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('synthetic denial','NotAllowedError'))")
 denied.goto(origin+'/record-offer/index.html');denied.locator('#consent').check();denied.locator('#start').click();wait(denied,"document.querySelector('#status').textContent.includes('permission denied')");assert denied.locator('#download').is_hidden();denied.close()
 # Deterministically simulate hidden-tab lifecycle in a test only.
 hidden=b.new_page();hidden.add_init_script("""(()=>{const f=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.testTracks=[];navigator.mediaDevices.getUserMedia=async(...a)=>{const s=await f(...a);testTracks=s.getTracks();return s}})()""")
 hidden.goto(origin+'/record-offer/index.html');hidden.locator('#consent').check();hidden.locator('#start').click();wait(hidden,"testTracks.length===1 && testTracks[0].readyState==='live'");hidden.wait_for_timeout(700);hidden.evaluate("Object.defineProperty(document,'hidden',{get:()=>true});document.dispatchEvent(new Event('visibilitychange'))")
 wait(hidden,"testTracks.every(t=>t.readyState==='ended')");assert hidden.locator('#start').is_disabled();hidden.close()
 print('PASS simulated permission denial and hidden-tab track cleanup',flush=True);b.close()
server.shutdown()
