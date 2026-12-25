"""Actual browser decoder fixture for the Play CTA, seek-after-metadata and one-shot fallback.

Fixture is synthetic video-only, not a production title. Optional WEBKIT mode
tests installed Linux WebKit, not an actual iPhone device.
"""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import json,os,re,subprocess,tempfile
ROOT=Path(__file__).resolve().parents[1]/'public'
EPOCH=1798070400000;sample=EPOCH+639572+618133+7500
NASA='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014323/Cosmic_Cycles-Echoes_of_the_Big_Bang_Concert_1080'
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path=='/feed/utc-clock':
   body=json.dumps({'epochMs':sample}).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body);return
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';img-src 'self';media-src 'self' https://assets.science.nasa.gov;connect-src 'self';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'")
  self.send_header('Referrer-Policy','no-referrer');super().end_headers()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(ROOT)));Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_port}'
try:
 with tempfile.TemporaryDirectory() as folder,sync_playwright() as p:
  # One frame per second, 947 seconds, 1080p, no audio/music. Metadata and clock
  # behavior are real; this is visibly a synthetic test fixture, never public.
  path=Path(folder)/'fixture.mp4'
  subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=navy:s=1920x1080:r=1','-t','947','-c:v','libx264','-preset','ultrafast','-threads','2','-pix_fmt','yuv420p','-an','-movflags','+faststart',str(path)],check=True)
  data=path.read_bytes();total=len(data)
  webkit=os.getenv('LIVE_IOS_WEBKIT')=='1'
  b=p.webkit.launch() if webkit else p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--mute-audio'])
  # Simulate iPhone Safari user agent and touch, but report engine accurately.
  for route,fail in [('/universe/live-guide.html',False),('/universe/tv-mode.html',True)]:
   c=b.new_context(**p.devices['iPhone 13'],ignore_https_errors=True)
   page=c.new_page();requests=[];errors=[];outside=[];page.on('pageerror',lambda e:errors.append(str(e)))
   def media(r):
    requests.append(r.request.url)
    if fail or not r.request.url.endswith('.mp4'):r.abort();return
    m=re.fullmatch(r'bytes=(\d+)-(\d*)',r.request.headers.get('range',''))
    start=int(m[1]) if m else 0;end=min(len(data)-1,int(m[2]) if m and m[2] else len(data)-1)
    if start>=len(data):r.abort();return
    h={'Content-Type':'video/mp4','Access-Control-Allow-Origin':'*','Accept-Ranges':'bytes','Content-Length':str(end-start+1)}
    if m:h['Content-Range']=f'bytes {start}-{end}/{total}'
    r.fulfill(status=206 if m else 200,headers=h,body=data[start:end+1])
   page.route(NASA+'*',media)
   page.goto(origin+route)
   expect(page.locator('#screen-title')).to_have_text('Cosmic Cycles: Echoes of the Big Bang')
   expect(page.locator('#channel-play')).to_be_visible()
   assert page.locator('#channel-video').evaluate("v=>!v.controls&&!v.hasAttribute('src')")
   assert not requests
   assert page.locator('.guide-card').count()==6 and page.locator('.guide-card > button:first-child').evaluate_all('(buttons)=>buttons.map(b=>b.id)')==['channel-space','channel-interviews','channel-intelligence','channel-culture','channel-cosmos','channel-life'] and page.locator('.future-lanes').count()==0
   page.locator('#channel-play').tap()
   if fail:
    expect(page.locator('#channel-status')).to_contain_text('Join again',timeout=15000)
    expect(page.locator('#channel-play')).to_be_visible();assert len(set(requests))==2,requests
    assert page.locator('#channel-video').evaluate("v=>!v.controls&&!v.hasAttribute('src')")
   else:
    expect(page.locator('#channel-status')).to_contain_text('Playing scheduled Space Visuals',timeout=20000)
    page.wait_for_function("()=>{const v=document.querySelector('#channel-video');return v.videoWidth===1920&&v.currentTime>=7.5&&!v.paused&&!v.seeking}",timeout=20000)
    time1=page.locator('#channel-video').evaluate('v=>v.currentTime');page.wait_for_timeout(1200);time2=page.locator('#channel-video').evaluate('v=>v.currentTime')
    assert time2>time1+.3,(time1,time2)
    assert page.locator('#channel-video').evaluate('v=>v.controls')
    page.locator('#join-channel').tap();expect(page.locator('#channel-play')).to_be_visible();assert page.locator('#channel-video').evaluate("v=>!v.controls&&!v.hasAttribute('src')")
   assert requests[0]==NASA+'.mp4',requests
   assert not errors,errors
   print('PASS',('Linux WebKit' if webkit else 'Chromium iPhone-emulated'),route,'bounded failure' if fail else 'decoded H264 fixture and advancing seek',flush=True)
   c.close()
  b.close()
finally:srv.shutdown()
