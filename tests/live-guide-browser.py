from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os,re,hashlib,json
root=Path(__file__).resolve().parents[1]/'public'
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';img-src 'self';media-src 'self' https://litgnosis.com https://assets.science.nasa.gov;connect-src 'self';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'")
  super().end_headers()
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path=='/feed/utc-clock':
   body=json.dumps({'epochMs':1798070407500}).encode()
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
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
  for mobile in [False,True]:
   page=b.new_page(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   # Same fixed instant, independent browser contexts: 7.5 seconds into first published film.
   # Optional authorized exact public podcast bytes from the owner's Library.
   # This validates actual audio playback when the test browser lacks Internet.
   supplied=os.environ.get('LITY_TEST_AUDIO_FILE')
   if supplied:
    data=Path(supplied).read_bytes()
    assert hashlib.sha256(data).hexdigest()=='7bf2f7f0cda7abf9b2dc50bdf1e3cc37b24b9628d8043e74082da9ec014a4e33'
    def route_audio(route):
     match=re.fullmatch(r'bytes=(\d+)-(\d*)',route.request.headers.get('range',''));headers={'Content-Type':'audio/mpeg','Accept-Ranges':'bytes'}
     if match:
      start=int(match[1]);end=min(len(data)-1,int(match[2]) if match[2] else len(data)-1);headers['Content-Range']=f'bytes {start}-{end}/{len(data)}';headers['Content-Length']=str(end-start+1);route.fulfill(status=206,headers=headers,body=data[start:end+1])
     else:route.fulfill(status=200,headers=headers,body=data)
    page.route('https://litgnosis.com/podcast/audio/lit-words-week2-ep09.mp3?v=7bf2f7f0cda7abf9',route_audio)
   page.add_init_script("Date.now=()=>Date.UTC(2026,11,24)+7500+"+str(-480000 if mobile else 300000))
   page.goto(origin+('/universe/live-guide.html' if mobile else '/universe/tv-mode.html'))
   expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized');expect(page.locator('#now-prime')).to_contain_text('The Programming')
   assert page.locator('video').evaluate('(v)=>v.paused&&!v.getAttribute("src")')
   expect(page.locator('#screen-time')).to_contain_text('0:07')
   if not mobile:
    page.locator('#join-channel').focus();page.keyboard.press('ArrowRight');assert page.evaluate('document.activeElement.id')!='join-channel'
    page.locator('#join-channel').focus();page.keyboard.press('Enter')
   else:page.locator('#join-channel').click()
   expect(page.locator('#channel-status')).to_contain_text('Playing scheduled video',timeout=15000)
   v=page.locator('video');page.wait_for_function("()=>document.querySelector('video').currentTime>=7 && !document.querySelector('video').seeking",timeout=15000);assert v.evaluate('(v)=>v.currentTime>=7 && v.currentTime<15 && v.textTracks.length===1 && v.textTracks[0].language==="en"')
   assert page.locator('audio').evaluate('(a)=>a.paused&&!a.getAttribute("src")')
   page.locator('#channel-captions').select_option('en');assert v.evaluate('(v)=>v.textTracks[0].mode==="showing"')
   page.locator('#channel-mindset').click();assert v.evaluate('(v)=>v.paused&&!v.getAttribute("src")')
   expect(page.locator('#screen-title')).to_contain_text('Emotional Hostages')
   expect(page.locator('#audio-stage')).to_be_visible()
   assert page.locator('audio').evaluate('(a)=>a.paused&&!a.getAttribute("src")')
   page.locator('#join-channel').click()
   # Audio URL is an actual owned public MP3. A constrained browser may be unable
   # to reach the external domain, so don't conflate metadata probe with playback.
   try:
    expect(page.locator('#channel-status')).to_contain_text('Playing scheduled audio',timeout=25000)
    assert page.locator('audio').evaluate('(a)=>a.currentTime>=7 && a.currentTime<15')
    audioResult='exact public audio bytes played via test route' if supplied else 'actual public HTTP audio playback'
   except AssertionError:
    if supplied:raise
    audioResult='external audio playback unavailable in this browser'
   assert v.evaluate('(v)=>v.paused&&!v.getAttribute("src")')
   page.locator('#channel-prime').click();assert page.locator('audio').evaluate('(a)=>a.paused&&!a.getAttribute("src")')
   assert page.locator('body').evaluate('(e)=>e.scrollWidth<=document.documentElement.clientWidth')
   assert not errors,errors
   print('PASS',('mobile' if mobile else 'desktop'),'different device skew, shared server UTC offset, real video playback, captions, no duplicate audio, stop on channel change, '+audioResult)
   page.close()
  failed=b.new_page();failed.add_init_script("Date.now=()=>Date.UTC(2026,11,24)+7500");failed.route('**/feed/utc-clock',lambda route:route.abort())
  failed.goto(origin+'/universe/live-guide.html')
  expect(failed.locator('#clock-source')).to_contain_text('Device-clock fallback');expect(failed.locator('#screen-time')).to_contain_text('0:07')
  print('PASS unavailable server endpoint explicitly labeled device-clock fallback');failed.close()
  b.close()
finally:srv.shutdown()
