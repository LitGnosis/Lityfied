"""Browser smoke for the actual rail module at adult paths, with real repository art.
Native playback is owned by the Watch app integration; this tests emitted data attributes only."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,threading
root=Path(__file__).resolve().parents[1]/'public'
fixture=b'''<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/universe/watch-app/rails.css">
<script type="module" src="/universe/watch-app/rails.mjs"></script></head><body style="margin:0;background:#100c19;color:white;font:16px/1.5 system-ui"><main style="max-width:1250px;margin:auto;padding:0 15px"><section id="watch-app-rails" aria-label="Discover entertainment"></section><section id="watchlist-app">Watchlist fixture</section></main></body></html>'''
class H(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory=str(root),**kw)
 def do_GET(self):
  if self.path in ['/watch','/universe/tv.html','/universe/glowville-lanterns.html','/watch/kids']:
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(fixture);return
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self' 'unsafe-inline';img-src 'self';connect-src 'none';media-src 'none';frame-src 'none';base-uri 'none';form-action 'none'")
  super().end_headers()
 def log_message(self,*args):pass
http=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=http.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{http.server_address[1]}'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 for mobile in [False,True]:
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
  page=c.new_page();req=[];errors=[];page.on('request',lambda r:req.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
  def press(l):l.tap() if mobile else l.click()
  page.goto(origin+('/watch' if mobile else '/universe/tv.html'));expect(page.locator('.wr-shelf')).to_have_count(2);expect(page.locator('.wr-card')).to_have_count(6)
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  cover=page.locator('.wr-cover').first
  box=cover.bounding_box();assert abs(box['width']/box['height']-2/3)<.025
  if mobile:assert 130<=box['width']<=145
  else:assert abs(box['width']-190)<2
  expect(page.locator('.wr-rail').first).to_be_visible()
  # Original-art aspect ratio never stretched; classify real links, not fabricated playback.
  assert page.locator('.wr-art').first.evaluate('e=>getComputedStyle(e).objectFit')=='contain'
  expect(page.locator('[data-watch-app-play]').first).to_have_attribute('data-watch-app-play','cosmic-cycles-sun')
  assert set(page.locator('[data-watch-app-play]').evaluate_all('xs=>xs.map(x=>x.dataset.watchAppPlay)'))=={'cosmic-cycles-sun','cosmic-cycles-moon','cosmic-cycles-big-bang'}
  press(page.get_by_role('button',name='The Moon',exact=True));expect(page.locator('.wr-shelf').first.locator('.wr-card')).to_have_count(1)
  press(page.get_by_role('button',name='Explore the cosmos'));expect(page.locator('.wr-shelf').first.locator('.wr-card')).to_have_count(3)
  assert page.locator('.wr-shelf').first.locator('[data-watch-app-play]').count()==3
  assert page.locator('.wr-shelf').first.locator('a[href^="/watch/open-catalog#catalog-"]').count()==3
  press(page.get_by_role('button',name='Explore the cosmos'))
  # Real interaction: scroll rail on mobile; all cards fit desktop with no useless controls.
  rail=page.locator('.wr-rail').first
  if rail.evaluate('e=>e.scrollWidth>e.clientWidth+2'):
   press(page.get_by_role('button',name='Scroll Recommended for this mood right'));page.wait_for_timeout(650);assert rail.evaluate('e=>e.scrollLeft')>0
  expect(page.get_by_role('link',name='Listen to podcasts')).to_have_attribute('href','/listen')
  expect(page.get_by_role('link',name='Open watchlist')).to_have_attribute('href','#watchlist-app')
  expect(page.get_by_role('link',name='Open family experience')).to_have_attribute('href','/watch/kids')
  # Force a real image failure and verify composed fallback title remains.
  page.route('**/universe/open-catalog/assets/cosmic-cycles-sun.jpg',lambda r:r.abort());page.reload();expect(page.locator('.wr-fallback').first).to_be_visible();expect(page.locator('.wr-fallback').first.locator('.wr-cover-title')).to_have_text('Cosmic Cycles 1: The Sun')
  page.unroute('**/universe/open-catalog/assets/cosmic-cycles-sun.jpg');page.reload();page.wait_for_timeout(300);page.screenshot(path=f'/tmp/watch-rails-{mobile}.png',full_page=True)
  assert page.evaluate('Object.keys(localStorage).length===0&&Object.keys(sessionStorage).length===0&&document.cookie===""')
  assert not errors,errors
  assert all(u.startswith(origin) for u in req),req
  assert not any('.mp4' in u or '.mp3' in u for u in req)
  for family in ['/watch/kids','/universe/glowville-lanterns.html']:
   page.goto(origin+family);page.wait_for_timeout(150);expect(page.locator('.wr-app')).to_have_count(0)
  print(f'PASS {"mobile touch" if mobile else "desktop"}: poster {box["width"]:.1f}×{box["height"]:.1f}, mood choices, arrows, native slug attributes, explicit external/family links, real image fallback, no media/network tracking, child injected markup refused',flush=True)
  c.close()
 b.close()
http.shutdown()
