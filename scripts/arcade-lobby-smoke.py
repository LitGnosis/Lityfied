from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
import os, re
root=Path(__file__).resolve().parents[1]
base=root/'public'
games=['fog-drift','tower-of-illusions','boundary-blitz','sovereign-aura']
class H(SimpleHTTPRequestHandler):
 def translate_path(self,path):
  rel=path.split('?',1)[0].lstrip('/')
  return str(base/rel)
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),H);Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
old=(base/'universe/arcade.html').read_text()
new=(root/'public/universe/arcade.html').read_text()
assert set(re.findall(r'href="([^"]+)"',old)).issubset(set(re.findall(r'href="([^"]+)"',new)))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader'])
 for width in (390,1440):
  page=b.new_page(viewport={'width':width,'height':900})
  requests=[];errors=[];page.on('request',lambda r:requests.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(origin+'/universe/arcade.html')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  all_count=page.locator('#continuum-games>article').count()
  page.locator('button[data-filter=new]').click()
  assert page.locator('#continuum-games>article:visible').count()==4
  assert page.locator('#arcade-count').inner_text()=='4 games shown'
  assert page.locator('button[data-filter=new]').get_attribute('aria-pressed')=='true'
  assert page.locator('.arcade-family article:visible').count()==2
  for slug in games:
   assert page.locator('#arcade-'+slug+' a').get_attribute('href')=='/universe/games/'+slug+'/index.html'
  for typ in ('racing','action','puzzle','strategy','cards','music','story'):
   page.locator('button[data-filter='+typ+']').click()
   assert page.locator('#continuum-games>article:visible').count()>0
   assert page.evaluate("Array.from(document.querySelectorAll('#continuum-games>article:not([hidden])')).every(x=>x.dataset.gameType.split(/\\s+/).includes('"+typ+"'))")
  page.locator('button[data-filter=all]').focus();page.keyboard.press('Enter')
  assert page.locator('#continuum-games>article:visible').count()==all_count
  assert page.locator("a[href='/lityfied-gaming-arcade/boundary-blitz.html']").is_visible()
  assert page.locator('.arcade-family iframe').count()==0
  for slug in games:
   page.goto(origin+'/universe/arcade.html');page.locator('button[data-filter=new]').click()
   with page.expect_navigation() as nav:
    page.locator('#arcade-'+slug+' a').click()
   response=nav.value
   assert response and response.status==200 and page.url==origin+'/universe/games/'+slug+'/index.html',(slug,page.url)
   assert page.locator('h1').is_visible()
  assert all(u.startswith(origin) for u in requests),requests
  assert not errors,errors
  print('PASS',width,all_count,'cards, filters, keyboard, family separation, all prior hrefs intact; all four new links navigated to real game pages',flush=True)
  page.close()
 b.close()
server.shutdown()
