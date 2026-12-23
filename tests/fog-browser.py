from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import tempfile
ROOT=Path(__file__).resolve().parents[1]/'public'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=ROOT))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/universe/games/fog-drift/'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/tmp/lityfied-release-20261222/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 for name,opt in [('desktop',dict(viewport={'width':1200,'height':850})),('mobile',dict(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2))]:
  page=browser.new_page(**opt);errors=[];external=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('request',lambda req: external.append(req.url) if not req.url.startswith(f'http://127.0.0.1:{server.server_port}') else None)
  page.goto(url)
  page.locator('#restart').click()
  for _ in range(60):
   if page.locator("#combo").inner_text()=="×2":break
   page.wait_for_timeout(50)
  assert int(page.locator('#score').inner_text())>=100, (name,page.locator('#score').inner_text())
  assert page.locator('#combo').inner_text()=='×2'
  original_boost=page.locator('#boost').evaluate('(e)=>e.value')
  if name=='desktop':
   page.keyboard.down('Shift');page.wait_for_timeout(500);page.keyboard.up('Shift')
  else:
   cdp=page.context.new_cdp_session(page)
   box=page.locator('[data-action=boost]').bounding_box(); pos={'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pos]});page.wait_for_timeout(500)
   cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  assert page.locator('#boost').evaluate('(e)=>e.value')<original_boost-5
  page.locator('#pause').click();s=page.locator('#score').inner_text();page.wait_for_timeout(300);assert page.locator('#score').inner_text()==s
  page.locator('#pause').click();page.wait_for_timeout(240);assert int(page.locator('#score').inner_text())>int(s)
  page.locator('#mute').click();assert page.locator('#mute').inner_text()=='Sound on'
  page.locator('#mute').click();assert page.locator('#mute').inner_text()=='Sound off'
  page.locator('#restart').click()
  if name=='desktop':
   page.keyboard.down('ArrowRight'); page.wait_for_timeout(2900);page.keyboard.up('ArrowRight')
  else:
   box=page.locator('[data-action=right]').bounding_box();pos={'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pos]});page.wait_for_timeout(2900);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  assert page.locator('#fog').evaluate('(e)=>e.value')>10
  assert page.locator('#combo').inner_text()=='×1'
  page.locator('#restart').click();assert float(page.locator('#fog').evaluate('(e)=>e.value'))<3
  assert int(page.locator('#score').inner_text())<15
  assert page.locator('#boost').evaluate('(e)=>e.value')>99
  assert not page.evaluate('document.documentElement.scrollWidth>innerWidth')
  page.wait_for_timeout(80)
  page.screenshot(path=f'/tmp/fog-{name}.png')
  assert not errors, errors
  assert not external,external
  print(name,'PASS: shard, combo, boost, pause, resume, mute, steer into fog, reset, no horizontal overflow or external requests')
  page.close()
 browser.close()
server.shutdown()
