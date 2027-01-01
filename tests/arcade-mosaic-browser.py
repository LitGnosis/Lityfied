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
  nav=page.get_by_role('navigation',name='Lityfied navigation')
  for label,href in [('Watch','/watch'),('Play','/play'),('Create','/creator-lab/landing.html'),('Learn','/watch/wisdom')]:
   expect(nav.get_by_role('link',name=label,exact=True)).to_have_attribute('href',href)
  assert page.evaluate("Boolean(document.querySelector('#family').compareDocumentPosition(document.querySelector('#continuum')) & Node.DOCUMENT_POSITION_FOLLOWING)")
  assert page.evaluate("document.querySelector('#arcade-discovery-toolbar').nextElementSibling.id==='arcade-empty' && document.querySelector('#arcade-empty').nextElementSibling.id==='continuum-games'")
  page.get_by_role('link',name='Search or browse adult games').click()
  assert page.locator('#arcade-search').bounding_box()['y']<height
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
  # Enter the existing standalone title from the real catalog card.
  page.get_by_role('link',name='Play Illusion Breaker: Ascension',exact=True).click()
  expect(page).to_have_url(origin+'/lityfied-gaming-arcade/illusion-breaker-ascension.html')
  nav=page.get_by_role('navigation',name='Lityfied navigation')
  for label,href in [('Watch','/watch'),('Play · Back to arcade','/play'),('Create','/creator-lab/landing.html'),('Learn','/watch/wisdom')]:
   expect(nav.get_by_role('link',name=label,exact=True)).to_have_attribute('href',href)
  guide=page.locator('#play-options');canvas=page.locator('#game');dock=page.locator('#control-dock')
  assert guide.evaluate('x=>x.open')
  page.locator('#start').click()
  expect(page.locator('#hud')).to_contain_text('Glass Market')
  expect(canvas).to_be_focused()
  assert not guide.evaluate('x=>x.open')
  expect(page.locator('#start')).to_be_visible()  # Story restart must remain reachable.
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
  # With the setup closed the active game and the first action controls
  # should appear within the viewport; no claim about arbitrary device sizes.
  surface=canvas.bounding_box();first=dock.locator('button').first.bounding_box()
  assert 0<=surface['y']<height and surface['y']+surface['height']<=height+1, surface
  assert 0<=first['y'] and first['y']+first['height']<=height+1, first
  page.keyboard.press('Q')
  expect(page.locator('#note')).to_contain_text('hidden platform')
  guide.locator('summary').click()
  assert guide.evaluate('x=>x.open')
  guide.locator('summary').click()
  assert not guide.evaluate('x=>x.open')
  assert not errors,errors
  assert all(u.startswith(origin+'/') or u.startswith('blob:') for u in requests),requests
  print('PASS',width,height,'sticky horizontally scrollable categories, accessible separate family gateway, responsive mosaic, real off-screen preview cleanup, search, no external requests')
  page.close()
 browser.close()
server.shutdown()
