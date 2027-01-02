"""Offline actual media fixture for browser-TV playback keys and hidden-page stop.
No physical TV certification, public media fetch, paid network service, or new title.
"""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import json, os, re, subprocess, tempfile

ROOT=Path(__file__).resolve().parents[1]/'public'
EPOCH=1798070400000
SAMPLE=EPOCH+7500
NASA='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014313/Cosmic_Cycles-The_Sun_Concert_50mbps'
class Static(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  if self.path=='/feed/utc-clock':
   data=json.dumps({'epochMs':SAMPLE}).encode()
   self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';img-src 'self';media-src 'self' https://assets.science.nasa.gov;connect-src 'self';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'")
  super().end_headers()

srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Static,directory=str(ROOT)))
Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_port}'
try:
 with tempfile.TemporaryDirectory() as d,sync_playwright() as p:
  # Synthetic 640 seconds, HD, one frame/second, no audio/music. Same duration window,
  # actual local browser-decoder fixture, not a production title.
  f=Path(d)/'decoder-fixture.mp4'
  subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=navy:s=1280x720:r=1','-t','640','-c:v','libx264','-preset','ultrafast','-threads','2','-pix_fmt','yuv420p','-an','-movflags','+faststart',str(f)],check=True)
  data=f.read_bytes();requests=[];errors=[];outside=[]
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,args=['--no-sandbox','--mute-audio','--autoplay-policy=no-user-gesture-required'])
  page=b.new_page(viewport={'width':1280,'height':900})
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script("window.__qaHidden=false;Object.defineProperty(document,'hidden',{get:()=>window.__qaHidden});")
  def intercept(route):
   u=route.request.url
   if not u.startswith(NASA):
    outside.append(u);route.abort();return
   requests.append(u)
   if not u.endswith('.mp4'):
    route.abort();return
   match=re.fullmatch(r'bytes=(\d+)-(\d*)',route.request.headers.get('range',''))
   start=int(match[1]) if match else 0;end=min(len(data)-1,int(match[2]) if match and match[2] else len(data)-1)
   if start>=len(data):route.abort();return
   headers={'Content-Type':'video/mp4','Access-Control-Allow-Origin':'*','Accept-Ranges':'bytes','Content-Length':str(end-start+1)}
   if match:headers['Content-Range']=f'bytes {start}-{end}/{len(data)}'
   route.fulfill(status=206 if match else 200,headers=headers,body=data[start:end+1])
  page.route(re.compile(r'^https://'),intercept)
  page.goto(origin+'/universe/tv-mode.html')
  expect(page.locator('#screen-title')).to_have_text('Cosmic Cycles: The Sun')
  expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized')
  assert not requests and page.locator('#channel-video').evaluate("v=>!v.hasAttribute('src')&&v.paused")
  page.locator('#join-channel').focus();page.keyboard.press('ArrowRight');assert page.evaluate("document.activeElement.id")!='join-channel'
  def remote(key='MediaPlayPause',legacy=0,repeat=False,target='join-channel'):
   page.evaluate('''args=>{const el=document.getElementById(args.target);let event=new KeyboardEvent('keydown',{key:args.key,repeat:args.repeat,bubbles:true,cancelable:true});Object.defineProperty(event,'keyCode',{value:args.legacy});el.dispatchEvent(event)}''',{'key':key,'legacy':legacy,'repeat':repeat,'target':target})
  # Existing form/dialog/ordinary navigation operations must not start playback.
  remote(target='channel-captions')
  remote(key='MediaFastForward',legacy=228)
  assert not requests
  remote()
  expect(page.locator('#join-channel')).to_have_attribute('aria-pressed','true')
  expect(page.locator('#channel-status')).to_contain_text('Playing scheduled Space Visuals',timeout=25000)
  page.wait_for_function("()=>document.querySelector('#channel-video').currentTime>=7&&!document.querySelector('#channel-video').paused")
  remote(repeat=True)
  expect(page.locator('#join-channel')).to_have_attribute('aria-pressed','true')
  remote(key='Unidentified',legacy=179)
  expect(page.locator('#join-channel')).to_have_attribute('aria-pressed','false')
  expect(page.locator('#channel-status')).to_contain_text('Paused by the remote')
  assert page.locator('#channel-video').evaluate("v=>!v.hasAttribute('src')&&v.paused")
  assert page.locator('#channel-audio').evaluate("a=>!a.hasAttribute('src')&&a.paused")
  assert page.locator('.visual-soundtrack audio').evaluate("a=>!a.hasAttribute('src')&&a.paused")
  remote(key='Unidentified',legacy=179)
  expect(page.locator('#join-channel')).to_have_attribute('aria-pressed','true')
  page.evaluate("window.__qaHidden=true;document.dispatchEvent(new Event('visibilitychange'))")
  expect(page.locator('#channel-status')).to_contain_text('TV playback stopped while the page was hidden')
  expect(page.locator('#join-channel')).to_have_attribute('aria-pressed','false')
  assert page.locator('#channel-video').evaluate("v=>!v.hasAttribute('src')&&v.paused")
  assert page.locator('#channel-audio').evaluate("a=>!a.hasAttribute('src')&&a.paused")
  # Neither a media key while hidden nor visibility restoration initiates playback.
  remote()
  page.evaluate("window.__qaHidden=false;document.dispatchEvent(new Event('visibilitychange'))")
  assert page.locator('#channel-video').evaluate("v=>!v.hasAttribute('src')&&v.paused")
  expect(page.locator('#join-channel')).to_have_attribute('aria-pressed','false')
  # Browser live-guide route retains original behavior and receives no new keys.
  page.goto(origin+'/universe/live-guide.html')
  remote()
  assert page.locator('#channel-video').evaluate("v=>!v.hasAttribute('src')&&v.paused")
  assert not errors,errors
  assert not outside,outside
  print('PASS TV-mode actual decoder playback and D-pad; modern and legacy Play/Pause; repeat, form and hidden guards; both media sources released; no autoplay on visibility return; live-guide unchanged',flush=True)
  b.close()
finally:srv.shutdown()
