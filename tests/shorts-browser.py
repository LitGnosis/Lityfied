"""Exercise the actual first-party shorts player on desktop/mobile with local media."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os, re
root=Path(__file__).resolve().parents[1]/'public'
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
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
  browser=p.chromium.launch(**options)
  for mobile in [False,True]:
   context=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844},is_mobile=mobile,has_touch=mobile)
   page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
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
   page.wait_for_function("()=>document.querySelector('video').currentTime>0.1",timeout=18000)
   expect(page.locator('#status')).to_contain_text('Playing The Borrowed Door')
   quality=page.locator('#quality')
   print('Playback diagnostics:',page.locator('video').evaluate("(v)=>({source:v.currentSrc,native:v.canPlayType('application/vnd.apple.mpegurl'),version:window.Hls?.version||null})"),quality.inner_text())
   # Native HLS or the JavaScript engine should expose the two real renditions.
   # If the browser cannot decode HLS, the original MP4 fallback must stay usable
   # and must not pretend quality options exist.
   if page.locator('video').evaluate("(v)=>v.currentSrc.startsWith('blob:')||v.currentSrc.includes('.m3u8')"):
    expect(page.locator('#quality option')).to_have_count(3,timeout=10000)
    expect(quality).to_be_enabled()
   else:expect(quality).to_be_disabled()

   # Exercise the end-event countdown without forcing the browser to wait full film length.
   page.locator('#auto-next').check()
   page.locator('video').evaluate("(v)=>{v.pause();v.dispatchEvent(new Event('ended'));}")
   expect(page.locator('#next-card')).to_be_visible()
   expect(page.locator('#film-title')).to_have_text('Vespera and the Seventh Window',timeout=8000)
   page.wait_for_function("()=>document.querySelector('video').currentTime>0.1",timeout=15000)
   assert page.locator('video').evaluate('(v)=>v.muted')
   assert page.evaluate('localStorage.length===0&&sessionStorage.length===0')
   assert not errors,errors
   context.close()
  browser.close()
 print('PASS: desktop and mobile real local MP4/HLS playback, deep link, captions, countdown and no storage.')
finally:srv.shutdown()
