"""Exercise retained Shorts player in a loopback-only pre-retirement HTML fixture; production Shorts are withheld."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os, re
root=Path(__file__).resolve().parents[1]/'public'
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  if self.path.split("?")[0]=="/universe/shorts.html":
   body=(Path(__file__).parent/"fixtures/watch-legacy/shorts.html").read_bytes();self.send_response(200);self.send_header("Content-Type","text/html; charset=utf-8");self.end_headers();self.wfile.write(body);return
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self' blob:; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
 def guess_type(self,path):
  if path.endswith('.m3u8'):return 'application/vnd.apple.mpegurl'
  if path.endswith('.m4s'):return 'video/mp4'
  if path.endswith('.vtt'):return 'text/vtt'
  return super().guess_type(path)
 def send_head(self):
  self.remaining=None
  match=re.fullmatch(r'bytes=(\d+)-(\d*)',self.headers.get('Range',''));file=Path(self.translate_path(self.path))
  if not match or not file.is_file():return super().send_head()
  size=file.stat().st_size;start=int(match[1]);end=min(size-1,int(match[2]) if match[2] else size-1)
  if start>end:self.send_error(416);return None
  f=file.open('rb');f.seek(start);self.remaining=end-start+1
  self.send_response(206);self.send_header('Content-Type',self.guess_type(str(file)));self.send_header('Accept-Ranges','bytes');self.send_header('Content-Range',f'bytes {start}-{end}/{size}');self.send_header('Content-Length',str(self.remaining));self.end_headers();return f
 def copyfile(self,source,output):
  if self.remaining is None:return super().copyfile(source,output)
  while self.remaining:
   data=source.read(min(65536,self.remaining))
   if not data:break
   output.write(data);self.remaining-=len(data)
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)))
Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_address[1]}'
try:
 with sync_playwright() as p:
  options={'args':['--no-sandbox','--mute-audio']}
  if os.environ.get('CHROMIUM'):options['executable_path']=os.environ['CHROMIUM']
  engine=os.environ.get('BROWSER','chromium');browser=(p.webkit.launch() if engine=='webkit' else p.chromium.launch(**options))
  for mobile in ([True] if os.environ.get("MOBILE_ONLY") else [False,True]):
   context=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844},is_mobile=mobile,has_touch=mobile)
   page=context.new_page();errors=[];requested=[];page.on('request',lambda r:requested.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(origin+'/universe/shorts.html?film=vespera-seventh-window')
   expect(page.locator('#film-title')).to_have_text('Vespera and the Seventh Window')
   assert page.locator('video').evaluate('(v)=>v.paused&&!v.getAttribute("src")&&v.muted')
   assert page.locator('#film-list button').count()==2
   page.locator('#start').click()
   page.wait_for_function("()=>document.querySelector('video').currentTime>0.1",timeout=15000)
   expect(page.locator('#status')).to_contain_text('Playing Vespera')
   assert page.locator('video').evaluate('(v)=>v.textTracks.length===2')
   page.locator('#captions').select_option('es')
   assert page.locator('video').evaluate("(v)=>Array.from(v.textTracks).some(t=>t.language==='es'&&t.mode==='showing')")
   page.locator('#prev').click()
   expect(page.locator('#film-title')).to_have_text('The Borrowed Door')
   try:page.wait_for_function("()=>document.querySelector('video').currentTime>0.1",timeout=18000)
   except Exception:
    print('Title switch state:',page.locator('video').evaluate("(v)=>({src:v.currentSrc,time:v.currentTime,ready:v.readyState,paused:v.paused,ended:v.ended,error:v.error?.code,network:v.networkState})"),page.locator('#status').inner_text(),flush=True)
    if engine!='webkit':raise
    expect(page.locator('#start')).to_be_visible();page.locator('#start').click()
    expect(page.locator('#start')).to_have_text('▶ Play film',timeout=15000);page.locator('#start').click()
    page.wait_for_function("()=>document.querySelector('video').currentTime>0.1",timeout=25000)
    print('Explicit stalled playback recovery succeeded')
   expect(page.locator('#status')).to_contain_text('Playing The Borrowed Door')
   quality=page.locator('#quality')
   print('Playback diagnostics:',page.locator('video').evaluate("(v)=>({source:v.currentSrc,native:v.canPlayType('application/vnd.apple.mpegurl'),version:window.Hls?.version||null})"),quality.inner_text())
   # Change real stream levels, verify decoded dimensions and requested fragments.
   adaptive=page.locator('video').evaluate("(v)=>v.currentSrc.startsWith('blob:')||v.currentSrc.includes('.m3u8')")
   if adaptive:
    expect(page.locator('#quality option')).to_have_count(3,timeout=10000);expect(quality).to_be_enabled()
    for height in [240,360]:
     quality.select_option(label=f'{height}p · data saver')
     page.wait_for_function(f"()=>document.querySelector('video').videoHeight==={height}&&!document.querySelector('video').seeking",timeout=18000)
     expect(page.locator('#quality-readout')).to_contain_text(f'{height}p')
     assert any(f'/{height}p-' in url or f'/{height}p.m3u8' in url for url in requested),requested
     print('Verified actual decoded rendition',height,'p')
    quality.select_option('auto');expect(quality).to_have_value('auto');expect(page.locator('#quality-readout')).to_contain_text('Auto adaptive')
    page.wait_for_function("()=>[240,360].includes(document.querySelector('video').videoHeight)&&!document.querySelector('video').paused")
   else:
    expect(quality).to_be_disabled()
    if engine=='chromium':raise AssertionError('Chromium failed adaptive HLS playback')
   page.locator('#captions').select_option('en')
   assert page.locator('video').evaluate("(v)=>Array.from(v.textTracks).some(t=>t.language==='en'&&t.mode==='showing')")
   page.locator('#sound').click();assert page.locator('video').evaluate('(v)=>!v.muted')
   page.locator('#sound').click()
   # Reach the actual end through a real seek, not a dispatched synthetic event.
   page.locator('#auto-next').check()
   page.locator('video').evaluate("(v)=>{v.currentTime=v.duration-.35;}")
   expect(page.locator('#next-card')).to_be_visible(timeout=15000)
   assert page.locator('video').evaluate('(v)=>v.ended')
   expect(page.locator('#next-copy')).to_contain_text('Up next: Vespera')
   expect(page.locator('#film-title')).to_have_text('Vespera and the Seventh Window',timeout=8000)
   page.wait_for_function("()=>document.querySelector('video').currentTime>0.1",timeout=15000)
   expect(page.locator('#quality')).to_be_disabled()
   assert page.locator('video').evaluate('(v)=>v.muted')
   assert page.evaluate('localStorage.length===0&&sessionStorage.length===0')
   assert not errors,errors
   # Explicit adaptive failure: block the reviewed HLS manifests and verify the
   # real same-origin MP4, not a simulated status/placeholder or fake quality.
   page.route('**/universe/hls/borrowed-door/**',lambda route:route.abort())
   page.goto(origin+'/universe/shorts.html')
   page.locator('#start').click()
   page.wait_for_function("()=>document.querySelector('video').currentSrc.endsWith('/the-borrowed-door.mp4')&&document.querySelector('video').currentTime>.1",timeout=25000)
   expect(page.locator('#quality')).to_be_disabled();expect(page.locator('#quality-readout')).to_contain_text('540p · original MP4')
   assert not errors,errors
   print('Verified deliberate HLS failure and real original MP4 fallback')
   # Local memory is opt-in; before enabling, no storage entry exists.
   assert page.evaluate('localStorage.length===0')
   page.locator('#remember-place').check()
   page.locator('video').evaluate('(v)=>{v.currentTime=8.5;}')
   page.wait_for_function("()=>!document.querySelector('video').seeking&&document.querySelector('video').currentTime>=8")
   page.locator('video').evaluate('v=>v.pause()')
   expect(page.locator('#resume-place')).to_be_visible()
   place=page.evaluate("JSON.parse(localStorage.getItem('lityfied-short-place-v1'))")
   assert place['enabled'] and place['place']['id']=='borrowed-door' and 8<=place['place']['second']<13
   saved=place['place']['second']
   page.reload();expect(page.locator('#resume-place')).to_be_visible()
   assert page.locator('video').evaluate('(v)=>v.paused&&!v.getAttribute("src")')
   page.locator('#resume-place').click()
   page.wait_for_function(f"()=>document.querySelector('video').currentTime>={saved}-.2&&!document.querySelector('video').seeking",timeout=25000)
   page.locator('#clear-place').click();expect(page.locator('#resume-place')).to_be_hidden();expect(page.locator('#remember-place')).not_to_be_checked()
   assert page.evaluate('localStorage.length===0')
   print('Verified explicit opt-in, exact saved point, reload resume, clear and default no storage')
   if mobile and engine=='chromium':
    # Genuine emulated touch input through Chromium CDP, rather than dispatching
    # synthetic pointer events into the application.
    page.locator('#swipe-pad').scroll_into_view_if_needed()
    box=page.locator('#swipe-pad').bounding_box();assert box and box['width']>130
    session=context.new_cdp_session(page);y=box['y']+box['height']/2
    def touch(kind,x=None):
     session.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[] if x is None else [{'x':x,'y':y}]})
    touch('touchStart',box['x']+box['width']*.8);touch('touchMove',box['x']+box['width']*.3);touch('touchEnd')
    expect(page.locator('#film-title')).to_have_text('Vespera and the Seventh Window')
    page.wait_for_function("()=>document.querySelector('video').currentTime>.1",timeout=15000)
    print('Verified genuine emulated mobile touch swipe and next film playback')
    session.detach()
   assert not errors,errors
   context.close()
  browser.close()
 print('PASS: fixture-only desktop and mobile real local MP4/HLS playback, deep link, captions, countdown and no storage.')
finally:srv.shutdown()
