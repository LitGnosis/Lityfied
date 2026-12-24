"""Actual theater module and Watch player markup; local cleared HLS/MP4 fixtures."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os, re
root=Path(__file__).resolve().parents[1]/'public'
# Retired short titles are fixture-only: preserve HLS and player behavior without reopening public routes.
section=(Path(__file__).parent/'fixtures/watch-legacy/player-section.html').read_text()
html=('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/watch-qa.css"><link rel="stylesheet" href="/universe/watch-app/theater.css"><a id="hero-play" href="/universe/watch-borrowed-door.html" data-watch-app-play="borrowed-door">Play The Borrowed Door</a><button id="rail-play" type="button" data-watch-app-play="vespera-seventh-window">Play Vespera</button><div id="original-parent"><p id="before">Before</p>'+section+'<p id="after">After</p></div><dialog id="watch-app-theater" aria-label="Lityfied theater"></dialog><script src="/universe/cinema-player.js"></script><script src="/universe/lityfied-tv.js"></script><script type="module" src="/universe/watch-app/theater.mjs"></script>').encode()
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
 def do_GET(self):
  if self.path=='/watch-qa.css':
   css=b'video{display:block;max-width:100%;width:100%;height:auto}figure{margin:0}button{min-height:44px}select{max-width:100%}.tv-layout{display:grid;gap:1rem}#original-parent{max-width:100%}'
   self.send_response(200);self.send_header('Content-Type','text/css');self.send_header('Content-Length',str(len(css)));self.end_headers();self.wfile.write(css);return
  if self.path in ('/watch','/watch/kids','/universe/tv.html'):
   self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(html)));self.end_headers();self.wfile.write(html);return
  return super().do_GET()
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
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--mute-audio'])
  for mobile in [False,True]:
   page=b.new_page(viewport={'width':390 if mobile else 1280,'height':844},has_touch=mobile,is_mobile=mobile)
   errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
   page.goto(origin+'/watch')
   dialog=page.locator('#watch-app-theater');video=page.locator('#lityfied-tv-player');quality=page.locator('#lityfied-tv-quality')
   expect(dialog).to_have_attribute('data-theater-ready','true')
   page.evaluate("()=>{window.originalSection=document.querySelector('#lityfied-tv');window.originalVideo=document.querySelector('#lityfied-tv-player');}")
   assert video.evaluate('v=>v.paused');assert not any('/universe/hls/' in url for url in requests)
   page.locator('#hero-play').click()
   expect(dialog).to_be_visible();expect(dialog.get_by_role('button',name='Close theater')).to_be_focused()
   assert page.evaluate("()=>window.originalSection===document.querySelector('#watch-app-theater #lityfied-tv')&&window.originalVideo===document.querySelector('#watch-app-theater #lityfied-tv-player')")
   assert page.locator('#lityfied-tv-player').count()==1
   assert dialog.evaluate('d=>d.getBoundingClientRect().width===innerWidth&&Math.abs(d.getBoundingClientRect().height-innerHeight)<2')
   page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return !v.paused&&v.currentTime>.1&&v.videoHeight>0}",timeout=20000)
   expect(quality).to_be_enabled()
   for h in [240,360]:
    quality.select_option(label=f'{h}p · data saver')
    page.wait_for_function(f"()=>document.querySelector('#lityfied-tv-player').videoHeight==={h}&&!document.querySelector('#lityfied-tv-player').seeking",timeout=18000)
   video.evaluate("v=>{Array.from(v.textTracks).find(t=>t.language==='en').mode='showing';v.currentTime=2}")
   page.wait_for_function("()=>!document.querySelector('#lityfied-tv-player').seeking")
   dialog.get_by_role('button',name='Seek forward 10 seconds').click()
   page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.currentTime>=11&&!v.seeking}")
   dialog.get_by_role('button',name='Seek backward 10 seconds').click()
   page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.currentTime<8&&!v.seeking}")
   if mobile:
    # Native touch events via Playwright touchscreen, above the native controls.
    video.scroll_into_view_if_needed();box=video.bounding_box();assert box and box['height']>80,box
    start=video.evaluate('v=>v.currentTime');x=box['x']+box['width']*.8;y=box['y']+box['height']*.32
    page.touchscreen.tap(x,y);page.touchscreen.tap(x,y)
    page.wait_for_function(f"()=>document.querySelector('#lityfied-tv-player').currentTime>{start+8}",timeout=8000)
   dialog.get_by_role('button',name='Go to lineup').click()
   expect(dialog.locator('[data-tv-slug=borrowed-door]')).to_be_focused()
   if mobile:dialog.get_by_role('button',name='Close theater').click()
   else:page.keyboard.press('Escape')
   expect(dialog).not_to_be_visible();expect(page.locator('#hero-play')).to_be_focused()
   assert page.evaluate("()=>window.originalSection===document.querySelector('#original-parent>#lityfied-tv')&&window.originalVideo===document.querySelector('#lityfied-tv-player')&&window.originalSection.previousElementSibling.id==='before'&&window.originalSection.nextElementSibling.id==='after'")
   assert video.evaluate('v=>v.paused')
   page.wait_for_function("()=>!history.state?.lityfiedWatchTheater")
   # Simulate a late HLS autoplay callback while the dialog is closed. It must
   # pause rather than restart audio, without replacing the existing player.
   video.evaluate('v=>v.play().catch(()=>{})');page.wait_for_timeout(350);assert video.evaluate('v=>v.paused')
   page.locator('#rail-play').click();expect(dialog).to_be_visible()
   page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.currentSrc.endsWith('/short.mp4')&&!v.paused&&v.currentTime>.1}",timeout=20000)
   assert video.evaluate("v=>Array.from(v.textTracks).some(t=>t.language==='en'&&t.mode==='showing')")
   page.go_back();expect(dialog).not_to_be_visible();expect(page.locator('#rail-play')).to_be_focused();assert video.evaluate('v=>v.paused')
   page.route('**/universe/hls/borrowed-door/**',lambda route:route.abort())
   page.locator('#hero-play').click();expect(dialog).to_be_visible()
   page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.currentSrc.endsWith('/the-borrowed-door.mp4')&&v.currentTime>.1&&!v.paused}",timeout=25000)
   expect(quality).to_be_disabled();expect(page.locator('#lityfied-tv-quality-readout')).to_contain_text('540p · original MP4')
   dialog.get_by_role('button',name='Close theater').click();expect(dialog).not_to_be_visible();assert video.evaluate('v=>v.paused')
   assert not errors,errors
   print('PASS','mobile emulated' if mobile else 'desktop','native dialog, exact original DOM/video, actual HLS 240/360 and MP4 fallback, captions, seek, focus restore, Back/Escape, delayed playback guard',flush=True)
   page.close()
  # Deliberately inject the adult fixture into a family path. Module must remain inert.
  page=b.new_page();page.goto(origin+'/watch/kids');page.wait_for_timeout(300)
  assert not page.locator('#watch-app-theater').get_attribute('data-theater-ready')
  assert page.locator('#watch-app-theater').locator('button').count()==0
  b.close()
finally:srv.shutdown()
