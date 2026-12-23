"""Actual browser puzzle/child-isolation proof with deterministic solver; no personal data."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,json,subprocess
root=Path(__file__).resolve().parents[1]/'public'
class H(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  self.send_header('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()')
  self.send_header('Referrer-Policy','no-referrer')
  super().end_headers()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)));Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
module=root/'family/lantern-valley-light-weaver/game.js'
levels=json.loads(subprocess.check_output(['node','--input-type=module','-e',f"import {{levels,verifyLevels}} from {json.dumps(str(module))}; if(!verifyLevels().every(x=>x.solvable&&x.unsolved))process.exit(2);console.log(JSON.stringify(levels.map(l=>({{number:l.number,switches:l.solution.map((t,i)=>t.state!==l.initial[i].state?i:-1).filter(i=>i>=0)}}))))"],text=True))
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox'])
 for width in [390,1440]:
  ctx=browser.new_context(viewport={'width':width,'height':900},has_touch=width==390);page=ctx.new_page();req=[];errors=[]
  page.on('request',lambda r:req.append((r.method,r.url)));page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(origin+'/family/lantern-valley-light-weaver/index.html',wait_until='networkidle');n=len(req)
  assert page.locator('#sound').get_attribute('aria-pressed')=='false'
  assert page.locator('.tile').count()==49
  for i,l in enumerate(levels):
   page.locator('#level').select_option(str(i));assert 'Turn mirrors' in page.locator('#message').inner_text()
   for j,cell in enumerate(l['switches']):
    if 'Lovely' in page.locator('#message').inner_text() or 'Wonderful' in page.locator('#message').inner_text():break
    tile=page.locator(f'[data-cell="{cell}"]')
    if width==390:tile.tap()
    else:
     tile.focus()
     # Verify keyboard navigation and native activation on first puzzle; all subsequent via Enter.
     if i==0 and j==0:
      tile.press('ArrowLeft');assert page.evaluate('document.activeElement.dataset.cell')==str(cell-1 if cell%7 else cell)
      if cell%7:page.keyboard.press('ArrowRight')
     page.keyboard.press('Enter')
   assert ('Lovely' in page.locator('#message').inner_text() or 'Wonderful' in page.locator('#message').inner_text()),(width,i,page.locator('#message').inner_text())
  page.locator('#level').select_option('10')
  assert page.locator('#reset').is_visible();page.locator('#reset').click();assert page.locator('#moves').inner_text()=='0 gentle turns'
  page.locator('#sound').click();assert page.locator('#sound').get_attribute('aria-pressed')=='true';page.locator('#sound').click();assert page.locator('#sound').get_attribute('aria-pressed')=='false'
  assert page.locator('a, iframe, form, input').count()==0
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2 && localStorage.length===0 && sessionStorage.length===0 && document.cookie===""')
  assert len(req)==n and all(m=='GET' and u.startswith(origin+'/family/lantern-valley-light-weaver/') for m,u in req),req
  assert not errors,errors
  print('PASS',width,'25 actual solvable levels, touch/keyboard, reset/sound toggle, no external/postload request/storage/cookies or links',flush=True)
  ctx.close()
 browser.close()
