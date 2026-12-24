"""Actual Watch player markup + cleared first-party media, isolated from unrelated site forms."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os, re
root=Path(__file__).resolve().parents[1]/'public'
# Retired short titles are fixture-only: preserve HLS and player behavior without reopening public routes.
section=(Path(__file__).parent/'fixtures/watch-legacy/player-section.html').read_text()
html=('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/watch-qa.css">'+section+'<script src="/universe/cinema-player.js"></script><script src="/universe/lityfied-tv.js"></script>').encode()
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
 def do_GET(self):
  if self.path=='/watch-qa.css':
   css=b'video{display:block;max-width:100%;width:100%;height:auto}figure{margin:0}button{min-height:44px}select{max-width:100%}'
   self.send_response(200);self.send_header('Content-Type','text/css');self.send_header('Content-Length',str(len(css)));self.end_headers();self.wfile.write(css);return
  if self.path=='/watch-qa':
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
   page.goto(origin+'/watch-qa')
   video=page.locator('#lityfied-tv-player');quality=page.locator('#lityfied-tv-quality')
   expect(quality).to_be_disabled();assert video.evaluate('v=>v.paused')
   assert page.evaluate('!navigator.mediaSession||navigator.mediaSession.metadata===null')
   video.evaluate('v=>v.muted=true')
   page.locator('[data-tv-slug=borrowed-door]').click()
   page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.currentTime>.1&&v.videoHeight>0&&!v.paused}",timeout=20000)
   expect(quality).to_be_enabled(timeout=15000)
   print("Quality options",quality.inner_text(),video.evaluate("v=>({time:v.currentTime,src:v.currentSrc,height:v.videoHeight})"),flush=True)
   for h in [240,360]:
    quality.select_option(label=f'{h}p · data saver')
    page.wait_for_function(f"()=>document.querySelector('#lityfied-tv-player').videoHeight==={h}&&!document.querySelector('#lityfied-tv-player').seeking",timeout=18000)
    expect(page.locator('#lityfied-tv-quality-readout')).to_contain_text(f'{h}p')
    assert any(f'/{h}p-' in u for u in requests),requests
   quality.select_option('auto')
   expect(page.locator('#lityfied-tv-quality-readout')).to_contain_text('Auto adaptive')
   assert page.evaluate("navigator.mediaSession?.metadata?.title==='The Borrowed Door'")
   video.evaluate("v=>{Array.from(v.textTracks).find(t=>t.language==='en').mode='showing';v.pause()}")
   assert page.evaluate("navigator.mediaSession?.playbackState==='paused'")
   page.locator('[data-tv-slug=vespera-seventh-window]').click()
   page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.currentSrc.endsWith('/short.mp4')&&v.currentTime>.1&&!v.paused}",timeout=20000)
   expect(quality).to_be_disabled()
   assert video.evaluate("v=>Array.from(v.textTracks).some(t=>t.language==='en'&&t.mode==='showing')")
   assert page.evaluate("navigator.mediaSession?.metadata?.title==='Vespera and the Seventh Window'")
   # Block the real HLS paths. Verify actual same-origin 540p MP4 fallback.
   page.route('**/universe/hls/borrowed-door/**',lambda route:route.abort());page.locator('[data-tv-slug=borrowed-door]').click()
   page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.currentSrc.endsWith('/the-borrowed-door.mp4')&&v.currentTime>.1&&!v.paused}",timeout=25000)
   expect(quality).to_be_disabled();expect(page.locator('#lityfied-tv-quality-readout')).to_contain_text('540p · original MP4')
   # Simulate frozen readout after genuine playback; media never silently skips.
   page.evaluate("""()=>{const v=document.querySelector('#lityfied-tv-player'),frozen=v.currentTime;Object.defineProperty(v,'currentTime',{configurable:true,get:()=>frozen,set:()=>{}})}""")
   expect(page.locator('#lityfied-tv-retry')).to_be_visible(timeout=25000)
   expect(page.locator('#lityfied-tv-status')).to_contain_text('Playback did not advance')
   expect(page.locator('#lityfied-tv-now')).to_contain_text('The Borrowed Door')
   assert page.evaluate('navigator.mediaSession?.metadata===null')
   assert not errors,errors
   print('PASS','mobile emulated' if mobile else 'desktop','actual Watch HLS 240p/360p/Auto, captions + MediaSession metadata/pause, real MP4 fallback, simulated frozen-clock recovery',flush=True)
   page.close()
  b.close()
finally:srv.shutdown()
