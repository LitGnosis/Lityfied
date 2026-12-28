from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright,expect
import os,re
root=Path(__file__).resolve().parents[1]
csp=re.search(r"\['/watch/public-domain','/universe/public-domain.html'\].*?value: \"([^\"]+)\"",(root/'next.config.ts').read_text(),re.S)[1]
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',csp);self.send_header('Referrer-Policy','no-referrer');super().end_headers()
 def do_GET(self):
  if self.path=='/watch/public-domain':self.path='/universe/public-domain.html'
  return super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root/'public')));Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  for width in [320,390,1440]:
   page=b.new_page(viewport={'width':width,'height':844});external=[];errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if r.request.url.startswith(origin+'/'):r.continue_()
    else:external.append(r.request.url);r.abort()
   page.route('**/*',route);page.goto(origin+'/watch/public-domain',wait_until='domcontentloaded')
   expect(page.locator('article.card')).to_have_count(2);assert not external
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   for cover in page.locator('.cover img').all():page.wait_for_function('(i)=>i.complete&&i.naturalWidth>0',arg=cover.element_handle())
   if os.getenv('PD_SHOTS'):page.screenshot(path=f"{os.getenv('PD_SHOTS')}/public-domain-{width}.png",full_page=True)
   for id,suffix in [('venus','GarvinVenuslecture2.mp4'),('heliophysics','TWITTER_720_13166_NASAClean_twitter_720.mp4')]:
    page.locator('button[data-pd-id='+id+']').click()
    expect(page.locator('#pd-player')).to_be_visible()
    expect(page.locator('#pd-status')).to_contain_text('Source temporarily unavailable',timeout=15000)
    assert external[-1].endswith(suffix),external
    expect(page.locator('#pd-media video')).to_have_count(0)
    page.locator('#pd-stop').click();expect(page.locator('#pd-player')).to_be_hidden()
   assert not errors,errors
   print('PASS',width,'public-domain posters, explicit media load, correct source, safe network failure',flush=True)
   page.close()
  b.close()
finally:server.shutdown()
