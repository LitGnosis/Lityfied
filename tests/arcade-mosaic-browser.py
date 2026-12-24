"""Exercise adult discovery with actual images, responsive sticky pills and no hidden previews."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os

root=Path(__file__).resolve().parents[1]/'public'
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width,height,mobile in [(1440,900,False),(390,844,True)]:
  page=browser.new_page(viewport={'width':width,'height':height},has_touch=mobile,is_mobile=mobile)
  errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
  page.goto(origin+'/universe/arcade.html')
  expect(page.locator('#arcade-count')).to_have_text('32 games shown')
  toolbar=page.locator('#arcade-discovery-toolbar')
  assert toolbar.evaluate("(x)=>getComputedStyle(x).position")=='sticky'
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  filters=page.locator('#arcade-filters')
  assert filters.evaluate("(x)=>x.scrollWidth>x.clientWidth")
  assert page.locator('.arcade-safe-filter').get_attribute('href')=='#family'
  assert page.locator('#family').is_visible()
  if not mobile:
   assert page.locator('#arcade-fog-drift').evaluate("(x)=>getComputedStyle(x).gridColumnEnd")=='span 8' or page.locator('#arcade-fog-drift').evaluate("(x)=>getComputedStyle(x).gridColumnStart")=='span 8'
  page.locator('button[data-filter=webgl]').click()
  expect(page.locator('#arcade-count')).to_have_text('2 games shown')
  assert page.locator('#arcade-fog-drift').is_visible() and page.locator('#arcade-sovereign-aura').is_visible()
  page.locator('button[data-filter=all]').click()
  expect(page.locator('#arcade-count')).to_have_text('32 games shown')
  card=page.locator('#arcade-fog-drift');control=card.locator('[data-arcade-preview]')
  control.scroll_into_view_if_needed()
  if mobile:control.tap()
  else:card.hover()
  expect(control).to_have_attribute('aria-pressed','true')
  card.locator('img').evaluate('x=>x.decode()')
  page.locator('footer').scroll_into_view_if_needed()
  expect(control).to_have_attribute('aria-pressed','false')
  expect(card.locator('img')).to_have_attribute('src','/universe/assets/arcade-key-art/fog-drift-capture.webp')
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  page.locator('#arcade-search').fill('tower')
  expect(page.locator('#arcade-count')).to_have_text('1 game shown')
  page.locator('#arcade-clear-search').click()
  expect(page.locator('#arcade-count')).to_have_text('32 games shown')
  assert not errors,errors
  assert all(u.startswith(origin+'/') or u.startswith('blob:') for u in requests),requests
  print('PASS',width,height,'sticky horizontally scrollable categories, accessible separate family gateway, responsive mosaic, real off-screen preview cleanup, search, no external requests')
  page.close()
 browser.close()
server.shutdown()
