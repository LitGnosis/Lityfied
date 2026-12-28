from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright,expect
import os,re
root=Path(__file__).resolve().parents[1]
csp=re.search(r"\['/watch/wisdom','/universe/wisdom.html'\].*?value: \"([^\"]+)\"",(root/'next.config.ts').read_text(),re.S)[1]
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def end_headers(self):
  if self.path.startswith('/universe/wisdom.html'):
   self.send_header('Content-Security-Policy',csp);self.send_header('Referrer-Policy','no-referrer')
  super().end_headers()
 def do_GET(self):
  if self.path=='/watch/wisdom':self.path='/universe/wisdom.html'
  return super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root/'public')));Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
sources={'james-allen':'https://drive.google.com/file/d/1qLSbNEhxn4KCdgQbM-uSU0EJv6bKmy8V/preview','helena-blavatsky':'https://drive.google.com/file/d/1MUHD6PRmAaTVLZc9I3AbPYzUuyyND7R1/preview'}
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  for width in (320,390,1440):
   page=b.new_page(viewport={'width':width,'height':844});external=[];errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    if r.request.url.startswith(origin+'/'):r.continue_()
    elif r.request.url in sources.values():
     external.append(r.request.url);r.fulfill(status=200,content_type='text/html',body='<html><body>Verified approved Drive preview fixture</body></html>')
    else:external.append(r.request.url);r.abort()
   page.route('**/*',route);page.goto(origin+'/watch/wisdom')
   expect(page.locator('article.card')).to_have_count(2);assert not external
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   for img in page.locator('.cover img').all():
    page.wait_for_function('(i)=>i.complete&&i.naturalWidth>0',arg=img.element_handle());rect=img.bounding_box();assert abs(rect['width']-rect['height'])<2
   for id,url in sources.items():
    page.locator(f'button[data-wisdom-id={id}]').click();expect(page.locator('#wisdom-player')).to_be_visible()
    expect(page.locator('#wisdom-media iframe')).to_have_count(1);expect(page.locator('iframe')).to_have_attribute('src',url)
    expect(page.frame_locator('iframe').locator('body')).to_contain_text('Verified approved Drive preview fixture')
    expect(page.locator('#wisdom-status')).to_have_text('Press play to watch with sound.')
    assert external[-1]==url
   page.locator('#wisdom-retry').click();expect(page.locator('iframe')).to_have_attribute('src',sources['helena-blavatsky'])
   page.locator('#wisdom-stop').click();expect(page.locator('#wisdom-player')).to_be_hidden();expect(page.locator('iframe')).to_have_count(0)
   assert not errors,errors
   print('PASS',width,'two exact approved Drive viewers, no passive third-party requests, close and retry',flush=True);page.close()
  b.close()
finally:server.shutdown()
