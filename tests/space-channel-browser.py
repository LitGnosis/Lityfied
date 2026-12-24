"""Real guide/browser playback of a NASA source explicitly documented as silent."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os,json,re,hashlib
ROOT=Path(__file__).resolve().parents[1]/'public'
EPOCH=1798070400000
NASA='https://assets.science.nasa.gov/'
capture=os.environ.get('NASA_QA_MOON_FILE')
SRC=NASA+'content/dam/science/cds/svs/a010000/a014300/'+('a014320/MoonCosmicCycles_NoAudioH264.webm' if capture else 'a014313/Cosmic_Cycles-The_Sun_Concert_50mbps.webm')
duration=618.133 if capture else 639.572
sample=EPOCH+7500+(639572 if capture else 0)
if capture:
 capture=Path(capture);size=capture.stat().st_size;assert size==76207487
 with capture.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()=='1fc305243e68114d03ea117df616dc37c1eb02c53770d7544345c97e6408577f'
 def exact_media(route):
  m=re.fullmatch(r'bytes=(\d+)-(\d*)',route.request.headers.get('range',''))
  start=int(m[1]) if m else 0;end=min(size-1,int(m[2]) if m and m[2] else size-1)
  if m:end=min(end,start+4*1024*1024-1)
  with capture.open('rb') as f:f.seek(start);body=f.read(end-start+1)
  headers={'Content-Type':'video/webm','Access-Control-Allow-Origin':'*','Accept-Ranges':'bytes','Content-Length':str(len(body))}
  if m:headers['Content-Range']=f'bytes {start}-{end}/{size}'
  route.fulfill(status=206 if m else 200,headers=headers,body=body)
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';img-src 'self';media-src 'self' https://litgnosis.com https://assets.science.nasa.gov;connect-src 'self';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'")
  self.send_header('Referrer-Policy','no-referrer')
  super().end_headers()
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path=='/feed/utc-clock':
   body=json.dumps({'epochMs':sample}).encode()
   self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body);return
  super().do_GET()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT)));Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_port}'
try:
 with sync_playwright() as p:
  options={'executable_path':os.environ.get('CHROMIUM','/tmp/chromium'),'args':['--no-sandbox','--mute-audio','--disable-dev-shm-usage']}
  if os.environ.get('HTTPS_PROXY'):options['proxy']={'server':os.environ['HTTPS_PROXY'],'bypass':'127.0.0.1,localhost'}
  b=p.chromium.launch(**options)
  for mobile in [False, True]:
   context=b.new_context(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile,ignore_https_errors=True)
   page=context.new_page();req=[];errors=[]
   page.on('request',lambda r:req.append((r.url,r.headers)));page.on('pageerror',lambda e:errors.append(str(e)))
   if capture:page.route(SRC,exact_media)
   page.goto(origin+('/universe/live-guide.html' if mobile else '/universe/tv-mode.html')+'?channel=space')
   expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized')
   expect(page.locator('#screen-title')).to_have_text('Cosmic Cycles: The Moon' if capture else 'Cosmic Cycles: The Sun')
   expect(page.locator('#space-credit')).to_be_visible()
   assert page.locator('#channel-captions').is_hidden()
   assert page.locator('video').evaluate('v=>!v.hasAttribute("src")&&v.getAttribute("poster").startsWith("/universe/open-catalog/assets/")')
   assert not any(u.startswith(NASA) for u,_ in req)
   page.locator('#join-channel').click()
   expect(page.locator('#channel-status')).to_contain_text('Playing scheduled Space Visuals',timeout=45000)
   page.wait_for_function("()=>{const v=document.querySelector('video');return v.videoWidth===1920&&v.currentTime>=7&&!v.paused&&!v.seeking}",timeout=45000)
   video=page.locator('video');meta=video.evaluate('v=>({w:v.videoWidth,h:v.videoHeight,duration:v.duration,time:v.currentTime,cross:v.crossOrigin,tracks:v.textTracks.length})')
   assert meta['w']==1920 and meta['h']==1080 and abs(meta['duration']-duration)<.1 and meta['cross']=='anonymous' and not meta['tracks'],meta
   assert any(u==SRC and not h.get('referer') and not h.get('cookie') for u,h in req),[(u.split('?')[0],sorted(h.keys()),bool(h.get('referer')),bool(h.get('cookie'))) for u,h in req if u.startswith(NASA)]
   assert page.locator('#channel-audio').evaluate('a=>!a.hasAttribute("src")&&a.paused')
   music=page.locator('.visual-soundtrack');expect(music).to_be_visible();expect(music).to_contain_text('Clair de Lune' if capture else 'Première Arabesque')
   if music.get_by_role('button',name='Play music',exact=True).is_visible():music.get_by_role('button',name='Play music',exact=True).click()
   page.wait_for_function("()=>{const a=document.querySelector('.visual-soundtrack audio');return !a.paused&&a.currentTime>0}",timeout=15000)
   page.locator('#join-channel').click();assert video.evaluate('v=>v.paused&&!v.hasAttribute("src")&&!v.hasAttribute("crossorigin")')
   expect(page.locator('#join-channel')).to_have_text('Join channel')
   assert page.locator('audio').evaluate_all('players=>players.every(a=>!a.hasAttribute("src")&&a.paused)')
   assert not errors,errors
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   print('PASS', 'mobile emulated' if mobile else 'desktop',meta,flush=True);context.close()
  b.close()
finally:srv.shutdown()
