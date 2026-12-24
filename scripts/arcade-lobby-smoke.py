"""Real catalog entry, filtering, launches and opt-in device-local adult history."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import os,json
root=Path(__file__).resolve().parents[1]
base=root/'public'
games=['fog-drift','tower-of-illusions','boundary-blitz','sovereign-aura']
key='lityfied.arcade.recent.v1'
class H(SimpleHTTPRequestHandler):
 def translate_path(self,path):return str(base/urlsplit(path).path.lstrip('/'))
 def do_GET(self):
  path=urlsplit(self.path).path
  if path in ['/arcade','/play']:target='/universe/arcade.html'
  elif path.startswith('/arcade/play/') and path.split('/')[-1] in games:target='/universe/games/'+path.split('/')[-1]+'/index.html'
  else:return super().do_GET()
  self.send_response(302);self.send_header('Location',target);self.end_headers()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),H);Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
catalog=origin+'/arcade'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width in (390,1440):
  context=b.new_context(viewport={'width':width,'height':900},has_touch=width==390,is_mobile=width==390)
  context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
  page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  def go():page.goto(catalog);assert page.url==origin+'/universe/arcade.html'
  def links():return page.locator('#arcade-recent-list a').evaluate_all("elements=>elements.map(a=>a.getAttribute('href'))")
  def launch(slug):
   link=page.locator('#arcade-'+slug+' a.btn').first
   with page.expect_navigation() as nav:
    if width==390:link.tap()
    else:link.focus();link.press('Enter')
   response=nav.value
   assert response and response.status==200 and page.url.endswith('/universe/games/'+slug+'/index.html'),(slug,page.url)
   assert page.locator('h1').is_visible()
  go()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert page.locator('#continuum-games>article').count()==32
  assert page.locator('.arcade-family article:visible').count()==2
  assert page.locator('.arcade-family iframe').count()==0
  assert page.locator('#arcade-recent-opt').get_attribute('aria-pressed')=='false'
  assert page.evaluate("(k)=>localStorage.getItem(k)===null",key)
  launch('fog-drift');go()
  assert links()==[] and page.evaluate("(k)=>localStorage.getItem(k)===null",key),'off by default records nothing'
  page.locator('#arcade-recent-opt').press('Enter') if width!=390 else page.locator('#arcade-recent-opt').tap()
  assert page.locator('#arcade-recent-opt').get_attribute('aria-pressed')=='true'
  launch('fog-drift');go()
  assert links()==['/arcade/play/fog-drift']
  launch('tower-of-illusions');go()
  assert links()==['/arcade/play/tower-of-illusions','/arcade/play/fog-drift']
  # Follow a saved shortcut through the actual route; it becomes the latest.
  with page.expect_navigation():
   page.locator('#arcade-recent-list a[href="/arcade/play/fog-drift"]').click()
  assert page.url.endswith('/universe/games/fog-drift/index.html')
  page.go_back();assert links()==['/arcade/play/fog-drift','/arcade/play/tower-of-illusions']
  page.reload();assert links()==['/arcade/play/fog-drift','/arcade/play/tower-of-illusions']
  # Family and outside platform clicks cannot be added. Navigation is blocked
  # by this test's network route; the actual anchor event is still exercised.
  for anchor in [page.locator('.arcade-family a').first,page.locator('#continuum-games a[href^="https://"]').first]:
   anchor.click(modifiers=['Control'])
   for tab in list(context.pages):
    if tab!=page:tab.close()
  assert links()==['/arcade/play/fog-drift','/arcade/play/tower-of-illusions']
  # Storage is bounded to eight valid distinct catalog launches.
  page.evaluate("(k)=>localStorage.setItem(k,JSON.stringify({enabled:true,opened:[...document.querySelectorAll('#continuum-games a.btn[href^=\"/\"]')].map(a=>a.getAttribute('href')).slice(0,10)}))",key)
  page.reload();assert len(links())==8
  # Malformed/tampered history cannot create a URL or a family shortcut.
  page.evaluate("(k)=>localStorage.setItem(k,JSON.stringify({enabled:true,opened:['javascript:alert(1)','https://example.invalid','/family/lantern-valley-light-weaver/index.html','/arcade/play/fog-drift?secret=1','/arcade/play/fog-drift','/arcade/play/fog-drift']}))",key)
  page.reload();assert links()==['/arcade/play/fog-drift']
  page.locator('#arcade-recent-clear').click()
  assert links()==[] and page.locator('#arcade-recent-opt').get_attribute('aria-pressed')=='true'
  page.evaluate("localStorage.setItem('unrelated.preference','keep')")
  page.locator('#arcade-recent-opt').click()
  assert page.evaluate("(k)=>localStorage.getItem(k)===null&&localStorage.getItem('unrelated.preference')==='keep'",key)
  assert page.locator('#arcade-recent-opt').get_attribute('aria-pressed')=='false'
  page.locator('button[data-filter=new]').click()
  assert page.locator('#continuum-games>article:visible').count()==4
  for slug in games:
   game=page.locator('#arcade-'+slug+' a.btn').first
   assert game.get_attribute('href')=='/arcade/play/'+slug
   assert game.get_attribute('data-game-source')=='/universe/games/'+slug+'/index.html'
  for typ in ('racing','action','puzzle','strategy','cards','music','story'):
   page.locator('button[data-filter='+typ+']').click()
   assert page.locator('#continuum-games>article:visible').count()>0
   assert page.evaluate("Array.from(document.querySelectorAll('#continuum-games>article:not([hidden])')).every(x=>x.dataset.gameType.split(/\\s+/).includes('"+typ+"'))")
  page.locator('button[data-filter=all]').focus();page.keyboard.press('Enter')
  assert page.locator('#continuum-games>article:visible').count()==32
  page.locator('#arcade-search').fill('sovereign aura')
  assert page.locator('#arcade-sovereign-aura').is_visible() and page.locator('#arcade-fog-drift').is_hidden()
  page.locator('#arcade-clear-search').click();assert page.locator('#continuum-games>article:visible').count()==32
  assert page.locator("a[href='/lityfied-gaming-arcade/boundary-blitz.html']").is_visible()
  for slug in games:go();launch(slug)
  assert not errors,errors
  print('PASS',width,'32 adult cards, two family gateways; real entry/launch, filters/search; opt-in storage, recent navigation, dedupe, isolation, clear/disable, safe value validation',flush=True)
  context.close()
 # Storage denial must not claim success or create personal data.
 c=b.new_context();q=c.new_page()
 q.add_init_script("Storage.prototype.setItem=function(){throw new DOMException('Storage denied','SecurityError')}")
 q.goto(catalog);q.locator('#arcade-recent-opt').click()
 assert q.locator('#arcade-recent-opt').get_attribute('aria-pressed')=='false'
 assert 'did not allow' in q.locator('#arcade-recent-status').inner_text()
 print('PASS storage denial leaves history disabled')
 c.close();b.close()
server.shutdown()
