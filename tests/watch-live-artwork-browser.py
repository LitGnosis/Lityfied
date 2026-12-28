"""Artwork-first desktop and phone guide; no external video requests before user gesture."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import json,os,re
root=Path(__file__).resolve().parents[1]
csp=re.search(r"\['/watch/live','/watch/tv','/universe/live-guide.html','/universe/tv-mode.html'\].*?value: \"([^\"]+)\"",(root/'next.config.ts').read_text(),re.S)[1]
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',csp);super().end_headers()
 def do_GET(self):
  if self.path=='/feed/utc-clock':
   data=json.dumps({'epochMs':1798070407500}).encode()
   self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(data);return
  if self.path.split('?')[0] in ['/watch/live','/watch/tv']:
   self.path='/universe/live-guide.html' if self.path.startswith('/watch/live') else '/universe/tv-mode.html'
  return super().do_GET()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root/'public')));Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_port}'
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  for route in ['/watch/live','/watch/tv']:
   for width in [320,390,1440]:
    page=b.new_page(viewport={'width':width,'height':844},has_touch=width<500,is_mobile=width<500)
    errors=[];outside=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:outside.append(r.url) if not r.url.startswith(origin) else None)
    page.route(re.compile(r'^https://'),lambda r:r.abort())
    page.goto(origin+route,wait_until='domcontentloaded')
    expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized')
    expect(page.locator('.guide-card')).to_have_count(6)
    for card in page.locator('.guide-card').all():
     art=card.locator('.guide-cover');rect=art.bounding_box()
     assert abs(rect['width']-rect['height'])<2,rect
     image=art.locator('img');image.scroll_into_view_if_needed()
     page.wait_for_function('(i)=>i.complete&&i.naturalWidth>0',arg=image.element_handle())
     assert image.get_attribute('src').startswith('/universe/')
     expect(card.locator('.channel-now')).not_to_have_text('Loading schedule…')
     expect(card.locator('.guide-channel-name')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    assert not outside,outside
    assert page.locator('#channel-video').evaluate('v=>v.paused&&!v.hasAttribute("src")')
    assert not page.locator('.guide-info').first.evaluate('e=>e.open')
    page.locator('.guide-info').first.locator('summary').click()
    expect(page.locator('#clock-source')).to_be_visible()
    page.locator('.guide-info').first.locator('summary').click()
    if os.getenv('STREAMING_SHOTS'):
     page.evaluate('window.scrollTo(0,0)');page.screenshot(path=f"{os.getenv('STREAMING_SHOTS')}/{route.split('/')[-1]}-{width}.png",full_page=True)
    page.locator('#channel-interviews').click()
    expect(page.locator('#screen-title')).to_contain_text('Donald Hoffman')
    expect(page.locator('#channel-interviews')).to_have_attribute('aria-pressed','true')
    # One explicit click may request only its approved source; aborted test traffic fails closed.
    expect(page.locator('#channel-status')).to_contain_text('could not',timeout=30000)
    assert outside and all('peertube.beeldengeluid.nl/static/webseed/' in x for x in outside),outside
    assert page.locator('#channel-video').evaluate('v=>v.paused&&!v.hasAttribute("src")')
    assert not errors,errors
    print('PASS',route,width,'six square loaded covers, compact guide, exact tap-to-watch gesture and safe source failure',flush=True)
    page.close()
  b.close()
finally:srv.shutdown()
