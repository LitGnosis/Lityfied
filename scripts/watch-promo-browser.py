"""Browser regression through the real adult Watch theater markup and scripts.
A silent synthetic fixture is substituted for the approved movie bytes solely
for local testing, not published or presented as actual film/promo media."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import os,json,subprocess,tempfile
root=Path(__file__).resolve().parents[1];public=root/'public'
key='lityfied.watch.house-promo.v1'
with tempfile.TemporaryDirectory(prefix='watch-promo-qa-') as td:
 media=Path(td)/'silent-qa.mp4'
 subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=navy:size=320x180:rate=24:duration=225','-c:v','libx264','-threads','1','-an','-movflags','+faststart',str(media)],check=True)
 markup=(public/'universe/tv.html').read_text()
 if '/universe/watch-promo.js' not in markup:markup=markup.replace('</head>','<link rel="stylesheet" href="/universe/watch-promo.css"><script type="module" src="/universe/watch-promo.js"></script></head>')
 class H(SimpleHTTPRequestHandler):
  def translate_path(self,path):return str(public/urlsplit(path).path.lstrip('/'))
  def log_message(self,*args):pass
  def do_GET(self):
   path=urlsplit(self.path).path
   if path=='/watch':
    self.send_response(302);self.send_header('Location','/universe/tv.html'+('?' + urlsplit(self.path).query if urlsplit(self.path).query else ''));self.end_headers();return
   if path in ['/universe/tv.html','/universe/glowville-lanterns.html']:
    # Family route is intentionally fed the adult test markup to prove the path guard
    # cannot activate this module there even if accidentally included.
    data=markup.encode();self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
   if path=='/universe/friday-lore/vespera-and-the-seventh-window/short.mp4':
    data=media.read_bytes();self.send_response(200);self.send_header('Content-Type','video/mp4');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
   if path=='/watch/advertise':
    data=b'<h1>First-party studio destination fixture</h1>';self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data);return
   try:return super().do_GET()
   except (BrokenPipeError,ConnectionResetError):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),H);Thread(target=server.serve_forever,daemon=True).start()
 origin=f'http://127.0.0.1:{server.server_port}'
 with sync_playwright() as w:
  browser=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
  for width in (390,1440):
   context=browser.new_context(viewport={'width':width,'height':900},is_mobile=width==390,has_touch=width==390)
   context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
   p=context.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   def go():p.goto(origin+'/watch?title=vespera-seventh-window');p.locator('#watch-promo-consent').wait_for()
   def get():return p.evaluate("(k)=>JSON.parse(sessionStorage.getItem(k))",key)
   def select_play():
    button=p.locator('#lityfied-tv button[data-tv-slug="vespera-seventh-window"]')
    button.tap() if width==390 else button.click()
    p.locator('#lityfied-tv-player').evaluate("e=>e.scrollIntoView({block:'center'})")
    p.wait_for_function("()=>!document.querySelector('#lityfied-tv-player').paused&&document.querySelector('#lityfied-tv-player').readyState>=2")
   go();assert p.locator('#watch-promo-consent').get_attribute('aria-pressed')=='false';select_play();p.wait_for_timeout(1400)
   assert get() is None and p.locator('#watch-house-card').count()==0
   p.locator('#lityfied-tv-player').evaluate('e=>e.pause()')
   p.locator('#watch-promo-consent').click();assert get()['watch']==0
   select_play();p.wait_for_function("(k)=>JSON.parse(sessionStorage.getItem(k)).watch>.5",arg=key)
   before=get()['watch'];assert before<10
   # Playing while the theater is out of view must not silently accrue time.
   p.evaluate("window.scrollTo(0,0)");p.wait_for_timeout(600);hidden=get()['watch']
   p.wait_for_timeout(1100);assert abs(get()['watch']-hidden)<.3
   before=get()['watch']
   p.locator('#lityfied-tv-player').evaluate("e=>{e.pause();e.currentTime=70}")
   p.wait_for_timeout(900);assert abs(get()['watch']-before)<1, 'seek/pause cannot generate watch time'
   # Seed consented local state near the boundary to shorten browser QA.
   p.evaluate("(k)=>sessionStorage.setItem(k,JSON.stringify({version:1,consent:true,watch:89,next:90,offers:0,views:0,clicks:0}))",key)
   go();select_play()
   p.locator('#watch-house-card').wait_for(timeout=10000);assert get()['offers']==1;assert p.locator('#watch-house-cta').get_attribute('href')=='/books'
   assert 'STATIC CARD' in p.locator('#watch-house-card').inner_text()
   assert not p.locator('#lityfied-tv-player').evaluate('e=>e.paused'),'house card never pauses the film'
   p.locator('#watch-house-card').evaluate("e=>e.scrollIntoView({block:'center'})")
   p.wait_for_function("(k)=>JSON.parse(sessionStorage.getItem(k)).views===1",arg=key)
   assert get()['clicks']==0
   p.locator('#watch-house-dismiss').click();assert p.locator('#watch-house-card').count()==0
   assert not p.locator('#lityfied-tv-player').evaluate('e=>e.paused')
   after=get();assert after['next']>=570
   go();select_play();p.wait_for_timeout(1100);assert p.locator('#watch-house-card').count()==0 and get()['offers']==1
   # Seed just below the next genuine 480s frequency boundary; pure tests prove full interval.
   p.evaluate("([k,n])=>sessionStorage.setItem(k,JSON.stringify({version:1,consent:true,watch:n-1,next:n,offers:1,views:1,clicks:0}))",[key,after['next']])
   go();select_play();p.locator('#watch-house-card').wait_for(timeout=10000)
   p.locator('#watch-house-card').evaluate("e=>e.scrollIntoView({block:'center'})")
   p.locator('#watch-house-cta').click()
   p.wait_for_url('**/watch/advertise');assert get()['offers']==2 and get()['clicks']==1
   p.goto(origin+'/universe/glowville-lanterns.html');assert p.locator('#watch-promo-preferences').count()==0, 'family path never activates'
   go();p.locator('#watch-promo-consent').click();assert get() is None
   assert not errors,errors
   print('PASS',width,'actual theater launch, consent, real eligible watch increments, seek/pause rejection, static offer/view/click, cap persisted reload, dismiss without playback interruption, family guard, clear',flush=True)
   context.close()
  c=browser.new_context();p=c.new_page()
  p.add_init_script("const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='lityfied.watch.house-promo.v1')throw new DOMException('denied','SecurityError');return set.call(this,k,v)}")
  p.goto(origin+'/watch');p.locator('#watch-promo-consent').click();assert p.locator('#watch-promo-consent').get_attribute('aria-pressed')=='false'
  assert 'disabled' in p.locator('#watch-promo-status').inner_text() and p.locator('#watch-house-card').count()==0
  print('PASS session storage denial fails closed, no card',flush=True)
  c.close();browser.close()
 server.shutdown()
