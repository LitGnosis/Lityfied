from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os,re,hashlib,json
root=Path(__file__).resolve().parents[1]/'public'
EPOCH=1798070400000
clock_sample=EPOCH+7500
clock_requests=0
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';img-src 'self';media-src 'self' https://litgnosis.com https://assets.science.nasa.gov;connect-src 'self';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'")
  super().end_headers()
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path=='/feed/utc-clock':
   global clock_requests
   clock_requests+=1
   body=json.dumps({'epochMs':clock_sample}).encode()
   # 2026-12-24 00:00:07.500 UTC; fixed fixture, independent browser wall clocks.
   self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body);return
  super().do_GET()

 def send_head(self):
  self.remaining=None
  r=self.headers.get('Range','');match=re.fullmatch(r'bytes=(\d+)-(\d*)',r);file=Path(self.translate_path(self.path))
  if not match or not file.is_file():return super().send_head()
  size=file.stat().st_size;start=int(match[1]);end=min(size-1,int(match[2]) if match[2] else size-1)
  if start>end:self.send_error(416);return None
  f=file.open('rb');f.seek(start);self.remaining=end-start+1
  self.send_response(206);self.send_header('Content-Type',self.guess_type(str(file)));self.send_header('Accept-Ranges','bytes');self.send_header('Content-Range',f'bytes {start}-{end}/{size}');self.send_header('Content-Length',str(self.remaining));self.end_headers()
  return f
 def copyfile(self,source,output):
  if self.remaining is None:return super().copyfile(source,output)
  while self.remaining:
   data=source.read(min(65536,self.remaining))
   if not data:break
   output.write(data);self.remaining-=len(data)
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_address[1]}'

try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--mute-audio'])
  for mobile in [False,True]:
   clock_sample=EPOCH+7500
   context=b.new_context(viewport={'width':390 if mobile else 1280,'height':844},is_mobile=mobile,has_touch=mobile)
   page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.add_init_script("Date.now=()=>Date.UTC(2026,11,24)-86400000")
   page.goto(origin+('/universe/live-guide.html' if mobile else '/universe/tv-mode.html'))
   expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized')
   video=page.locator('video')
   assert video.evaluate('v=>v.paused&&!v.hasAttribute("src")')
   page.locator('#join-channel').click()
   page.wait_for_function("()=>document.querySelector('video').currentTime>=7&&!document.querySelector('video').paused",timeout=15000)
   page.locator('#channel-captions').select_option('en')
   video.evaluate('v=>{v.muted=true;v.volume=.35;v.currentTime=28;}')
   page.wait_for_function("()=>{const v=document.querySelector('video');return v.currentTime<20&&v.currentTime>=7&&!v.seeking}",timeout=15000)
   assert video.evaluate("v=>v.muted&&Math.abs(v.volume-.35)<.01")
   # Emulate visibility event with a fresh server clock sample. The new UTC
   # instant crosses the actual program boundary, not a mocked media element.
   page.wait_for_timeout(2300);old=clock_requests;clock_sample=EPOCH+224833+1500
   page.evaluate("()=>document.dispatchEvent(new Event('visibilitychange'))")
   page.wait_for_function("()=>document.querySelector('#screen-title').textContent==='The Borrowed Door'",timeout=10000)
   assert clock_requests>old
   page.wait_for_function("()=>{const v=document.querySelector('video');return v.currentSrc.endsWith('/the-borrowed-door.mp4')&&v.currentTime>=1&&!v.paused&&!v.seeking}",timeout=15000)
   assert video.evaluate("v=>v.muted&&Math.abs(v.volume-.35)<.01&&Array.from(v.textTracks).some(t=>t.language==='en'&&t.mode==='showing')")
   assert page.locator('audio').evaluate('a=>a.paused&&!a.hasAttribute("src")')
   # User pauses: release playback and honor the choice through another UTC sync.
   video.evaluate('v=>v.pause()')
   expect(page.locator('#join-channel')).to_have_text('Join channel')
   assert video.evaluate('v=>v.paused&&!v.hasAttribute("src")')
   page.wait_for_timeout(2300);clock_sample=EPOCH+224833+34000+2000;page.evaluate("()=>window.dispatchEvent(new Event('online'))")
   expect(page.locator('#screen-title')).to_have_text('Vespera and the Seventh Window',timeout=10000)
   assert video.evaluate('v=>v.paused&&!v.hasAttribute("src")')
   # Deliberate load failure exits with original-title link and no phantom play.
   page.route('**/friday-lore/vespera-and-the-seventh-window/short.mp4',lambda route:route.abort())
   page.locator('#join-channel').click()
   expect(page.locator('#join-channel')).to_have_text('Join channel',timeout=10000)
   expect(page.locator('#channel-status')).to_contain_text('could not')
   expect(page.locator('#channel-direct')).to_have_attribute('href','/universe/watch-vespera-seventh-window.html')
   # Simulate a browser whose reported media clock freezes after genuine
   # playback. Accelerate only the watchdog's monotonic time, not media bytes.
   clock_sample=EPOCH+7500;page.reload()
   expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized')
   page.locator('#join-channel').click()
   page.wait_for_function("()=>document.querySelector('video').currentTime>=8&&!document.querySelector('video').paused",timeout=15000)
   page.evaluate("""()=>{const v=document.querySelector('video'), frozen=v.currentTime;
     Object.defineProperty(v,'currentTime',{configurable:true,get:()=>frozen,set:()=>{}});}""")
   page.wait_for_timeout(1000)
   page.evaluate("""()=>{const original=performance.now.bind(performance);
     Object.defineProperty(performance,'now',{configurable:true,value:()=>original()+32000});}""")
   expect(page.locator('#channel-status')).to_contain_text('Playback did not advance',timeout=5000)
   expect(page.locator('#join-channel')).to_have_text('Join channel')
   assert video.evaluate('v=>v.paused&&!v.hasAttribute("src")')
   assert not errors,errors
   print('PASS', 'mobile emulated' if mobile else 'desktop','actual Prime decode, drift correction, simulated visibility/network clock resync, rollover, caption and audio controls, pause preserved, real blocked source fallback',flush=True)
   context.close()
  b.close()
finally:srv.shutdown()
