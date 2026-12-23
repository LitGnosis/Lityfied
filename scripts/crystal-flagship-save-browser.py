"""Actual local browser smoke of private saves, inputs and local statistics.
Run with CHROMIUM=/path/to/chromium python scripts/crystal-flagship-save-browser.py.
"""
import os,threading
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
def main():
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT/'public')))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 origin=f'http://127.0.0.1:{server.server_port}'
 url=origin+'/games/crystal-awakening/index.html'
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  for mobile in (False,True):
   c=browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1440,'height':900},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
   p=c.new_page();errors=[];egress=[];bad=[]
   p.on('pageerror',lambda err:errors.append(str(err)))
   p.on('request',lambda req:egress.append((req.method,req.url)) if not req.url.startswith(origin+'/games/crystal-awakening/') else None)
   p.on('response',lambda r:bad.append(r.url) if r.status>=400 and 'favicon' not in r.url else None)
   def tap(sel):
    loc=p.locator(sel).first
    (loc.tap if mobile else loc.click)();p.wait_for_timeout(100)
   def load():
    p.goto(url) if p.url!=url else p.reload()
    p.locator('#board .tile').first.wait_for()
   def snap(mode='challenge'):
    return p.evaluate("(mode)=>JSON.parse(localStorage.getItem('lityfied.crystal-awakening.v1')).checkpoints[mode]",mode)
   def totals():return p.evaluate("()=>JSON.parse(localStorage.getItem('lityfied.crystal-awakening.stats.v1'))")
   def hint_pair():
    tap('#hint')
    return list(map(int,p.locator('.tile.suggest').evaluate_all('(els)=>els.map(x=>x.dataset.pos)')))
   def make_move(kind=None):
    a,b=hint_pair(); a_sel=f'[data-pos="{a}"]';b_sel=f'[data-pos="{b}"]'
    if kind=='keyboard':
     p.locator(a_sel).focus();delta=b-a
     p.keyboard.press('Shift+'+{1:'ArrowRight',-1:'ArrowLeft',7:'ArrowDown',-7:'ArrowUp'}[delta])
    elif kind=='swipe':
     p.locator(a_sel).scroll_into_view_if_needed()
     a_box=p.locator(a_sel).bounding_box();b_box=p.locator(b_sel).bounding_box()
     x=a_box['x']+a_box['width']/2;y=a_box['y']+a_box['height']/2
     x2=b_box['x']+b_box['width']/2;y2=b_box['y']+b_box['height']/2
     cd=c.new_cdp_session(p)
     cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
     cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x2,'y':y2}]})
     cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
     cd.detach()
    else:tap(a_sel);tap(b_sel)
    p.wait_for_timeout(100)
   load()
   assert snap()['steps']==0 and totals()['opens']==1
   make_move('swipe' if mobile else 'keyboard')
   one=snap();assert one['steps']==1 and one['moves']==11 and totals()['moves']==1
   tap('#pause');paused=snap();assert paused['paused']
   load();assert snap()==paused and p.locator('#pause-cover').is_visible()
   assert totals()['opens']==2 and totals()['moves']==1 and totals()['starts']==1
   tap('#pause');assert snap()['paused'] is False
   challenge=snap()
   tap('[data-mode=relaxed]');assert p.locator('#moves').inner_text()=='∞'
   make_move();r=snap('relaxed');assert r['steps']==1 and snap()==challenge
   load();assert snap('relaxed')==r and p.locator('[data-mode=relaxed]').get_attribute('aria-pressed')=='true'
   tap('[data-mode=challenge]');assert snap()==challenge
   # Clear gate 1 through actual hints; then reload the saved won board with no extra win count.
   for _ in range(11):
    if snap()['status']!='playing':break
    make_move()
   assert snap()['status']=='won'
   won=snap();wins=totals()['wins']
   load();assert snap()==won and totals()['wins']==wins and p.locator('#summary').is_visible()
   tap('#next');assert snap()['id']==2
   # A changed UTC day invalidates stale Daily checkpoint but preserves Challenge.
   p.clock.set_fixed_time(1797984000000) # 2026-12-23 UTC
   tap('[data-mode=daily]');make_move();day=snap('daily');assert day['steps']==1
   p.clock.set_fixed_time(1798070400000)
   load();assert snap('daily')['day']!=day['day'] and snap('daily')['steps']==0 and snap()['id']==2
   tap('[data-mode=challenge]')
   p.get_by_text('Private play statistics & save controls').click()
   assert p.locator('#metric-wins').inner_text()==str(wins)
   tap('#clear-stats');assert all(totals()[k]==0 for k in ['opens','starts','moves','wins','hints'])
   tap('#stats-enabled');assert totals()['enabled'] is False
   load();assert totals()['enabled'] is False and totals()['opens']==0
   p.get_by_text('Private play statistics & save controls').click()
   p.once('dialog',lambda d:d.dismiss());tap('#reset-progress');assert snap()['id']==2
   p.once('dialog',lambda d:d.accept());tap('#reset-progress');assert snap()['id']==1 and snap()['steps']==0
   assert totals()['enabled'] is False and p.evaluate('document.documentElement.scrollWidth')<=p.viewport_size['width']+2
   assert not errors and not bad and not egress,(errors,bad,egress)
   assert c.cookies()==[]
   print(('mobile swipe/tap' if mobile else 'desktop keyboard/pointer')+': checkpoint, pause, mode isolation, clear and resume, UTC rollover, stat clear/opt-out, reset confirmation, width, cookies and egress PASS')
   c.close()
  # Corrupt legacy snapshot and storage disabled browser must be playable.
  c=browser.new_context();p=c.new_page()
  p.add_init_script("try{localStorage.setItem('lityfied.crystal-awakening.v1',JSON.stringify({completed:[1,3],checkpoints:{challenge:{id:9}},activeMode:'challenge'}))}catch{}")
  p.goto(url);p.locator('#board .tile').first.wait_for();assert '02' in p.locator('#chapter').inner_text()
  c.close()
  c=browser.new_context();p=c.new_page()
  p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked by test')}})")
  p.goto(url);p.locator('#board .tile').first.wait_for();assert 'Storage unavailable' in p.locator('#save-status').inner_text()
  p.locator('#hint').click();assert p.locator('.tile.suggest').count()==2
  print('Legacy migration, corrupted locked snapshot and storage-disabled play PASS')
  c.close();browser.close()
 server.shutdown()
if __name__=='__main__':main()
