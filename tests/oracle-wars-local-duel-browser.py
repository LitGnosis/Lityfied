import threading,os
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'; url=origin+'/games/oracle-wars/index.html'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 for mobile in (False,True):
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile)
  p=c.new_page(); errors=[];egress=[]
  p.on('pageerror',lambda err:errors.append(str(err)))
  p.on('request',lambda req:egress.append(req.url) if not req.url.startswith(url.rsplit('/',1)[0]+'/') else None)
  p.add_init_script("Math.random=()=>0.42")
  p.goto(url)
  def tap(sel):
   loc=p.locator(sel).first
   (loc.tap if mobile else loc.click)()
  def turn():return int(p.locator('#arena').get_attribute('data-turn'))
  def moves():return int(p.locator('#arena').get_attribute('data-moves'))
  def reveal(seat):
   assert p.locator('#handoff').is_visible()
   assert p.locator('#hand .card').count()==0 and p.locator('#end').is_disabled()
   assert 'Player '+str(seat+1) in p.locator('#handoff-title').inner_text()
   tap('#handoff-ready');assert not p.locator('#handoff').is_visible() and p.locator('#hand .card').count()>0
   assert not p.locator('#end').is_disabled()
  p.select_option('#play-mode','local');assert p.locator('#rival-deck-label').is_visible();tap('#start')
  played=set()
  for _ in range(8):
   seat=turn();reveal(seat)
   legal=p.locator('#hand .card:not([disabled])')
   if legal.count():
    before=moves();tap('#hand .card:not([disabled])')
    target=p.locator('#board .valid-target:not([disabled])')
    if target.count():tap('#board .valid-target:not([disabled])')
    if moves()>before:played.add(seat)
    if p.locator('#cancel').is_visible():tap('#cancel')
   tap('#end')
   assert turn()==1-seat
   p.wait_for_timeout(400)
   assert turn()==1-seat, 'CPU must not play in local duel'
  assert played=={0,1},played
  # Stop actions and let both players run out of cards; actual fatigue ends the match.
  for _ in range(50):
   if p.locator('#arena').get_attribute('data-phase')=='finished':break
   reveal(turn());tap('#end')
  assert p.locator('#arena').get_attribute('data-phase')=='finished'
  assert 'Player ' in p.locator('#status').inner_text() or 'draw' in p.locator('#status').inner_text()
  assert p.locator('#hand .card').count()==0
  tap('#status button:nth-of-type(2)');p.select_option('#play-mode','solo');tap('#start')
  assert not p.locator('#handoff').is_visible()
  tap('#end');p.wait_for_function("document.querySelector('#arena').dataset.turn==='0'")
  assert p.locator('#hand .card').count()>0
  assert p.evaluate('document.documentElement.scrollWidth')<=p.viewport_size['width']+2
  assert not egress and not errors and c.cookies()==[],(egress,errors)
  assert p.evaluate('localStorage.length')==0
  print(('mobile touch' if mobile else 'desktop pointer')+': two human seats play actual cards, pass-and-reveal hides hand, no CPU control, full match and winner, solo preserved, no cookie/storage/network, width PASS')
  c.close()
 b.close()
server.shutdown()
