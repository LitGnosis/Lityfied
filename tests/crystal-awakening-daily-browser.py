import threading,os
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from datetime import datetime,timezone,timedelta
root=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'; url=origin+'/games/crystal-awakening/index.html'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 for mobile in (False,True):
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile)
  p=c.new_page();errors=[];egress=[]
  p.on('pageerror',lambda err:errors.append(str(err)))
  p.on('request',lambda req:egress.append(req.url) if not req.url.startswith(url.rsplit('/',1)[0]+'/') else None)
  base=datetime(2026,12,20,12,tzinfo=timezone.utc)
  p.clock.set_fixed_time(base)
  p.goto(url)
  def tap(sel):
   loc=p.locator(sel).first
   (loc.tap if mobile else loc.click)()
  def save():return p.evaluate("JSON.parse(localStorage.getItem('lityfied.crystal-awakening.v1'))")
  def win():
   for _ in range(100):
    if p.locator('#summary').is_visible():break
    tap('#hint')
    pair=p.locator('.tile.suggest').evaluate_all('(els)=>els.map(x=>x.dataset.pos)')
    assert len(pair)==2
    if mobile:
     tap(f'[data-pos="{pair[0]}"]');tap(f'[data-pos="{pair[1]}"]')
    else:
     p.locator(f'[data-pos="{pair[0]}"]').focus()
     delta=int(pair[1])-int(pair[0])
     p.keyboard.press('Shift+'+{1:'ArrowRight',-1:'ArrowLeft',7:'ArrowDown',-7:'ArrowUp'}[delta])
   assert p.locator('#summary').is_visible() and 'gate cleared' in p.locator('#result-kicker').inner_text().lower()
  tap('[data-mode=daily]');win()
  assert save()['dailyCleared']==[0]
  assert '1 day' in p.locator('#daily-streak').inner_text()
  p.reload();assert p.locator('#summary').is_visible();assert save()['dailyCleared']==[0]
  tap('#next');win();assert save()['dailyCleared']==[0] # repeat same day
  p.clock.set_fixed_time(base+timedelta(days=1));p.reload()
  assert '1 day' in p.locator('#daily-streak').inner_text() and 'Clear today' in p.locator('#daily-clear').inner_text()
  win();assert save()['dailyCleared']==[0,1];assert '2 days' in p.locator('#daily-streak').inner_text()
  p.clock.set_fixed_time(base+timedelta(days=2));p.goto(url+'?daily=2026-12-22');old=save();tap('#play-shared');win();assert save()==old
  tap('#review');tap('#return-shared');assert save()==old
  p.clock.set_fixed_time(base+timedelta(days=3));p.goto(url)
  assert '0 days' in p.locator('#daily-streak').inner_text()
  assert p.locator('#daily-history li').count()==7
  p.get_by_text('Private play statistics & save controls').click()
  p.once('dialog',lambda d:d.accept());tap('#reset-progress');assert save()['dailyCleared']==[]
  assert not errors and not egress and c.cookies()==[], (errors,egress)
  assert p.evaluate('document.documentElement.scrollWidth')<=p.viewport_size['width']+2
  print(('touch mobile' if mobile else 'desktop keyboard')+': actual daily wins, dedupe, reload, midnight rollover, shared isolation, missed day, reset, no egress, no cookies, viewport PASS')
  c.close()
 b.close()
server.shutdown()
