"""Local actual Chromium QA for deterministic, private daily challenge links."""
import os,threading
from datetime import datetime,timezone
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
   p=c.new_page();p.clock.set_fixed_time(datetime(2026,12,23,tzinfo=timezone.utc))
   errors=[];egress=[]
   p.on('pageerror',lambda err:errors.append(str(err)))
   p.on('request',lambda req:egress.append(req.url) if not req.url.startswith(origin+'/games/crystal-awakening/') else None)
   def press(s):
    loc=p.locator(s).first
    (loc.tap if mobile else loc.click)()
    p.wait_for_timeout(100)
   def board():
    return p.locator('#board .tile').evaluate_all('(els)=>els.map(x=>x.getAttribute("aria-label"))')
   def snapshot():
    return p.evaluate("()=>[localStorage.getItem('lityfied.crystal-awakening.v1'),localStorage.getItem('lityfied.crystal-awakening.stats.v1')]")
   def move():
    press('#hint')
    pair=p.locator('.tile.suggest').evaluate_all('(els)=>els.map(x=>x.dataset.pos)')
    assert len(pair)==2
    for i in pair:press(f'[data-pos="{i}"]')
   p.goto(url);p.locator('#board .tile').first.wait_for()
   press('[data-mode=daily]');expected=board();move();saved=board()
   assert expected!=saved
   before=snapshot()
   press('#share-daily')
   link=p.locator('#share-url').input_value()
   assert link==url+'?daily=2026-12-23',link
   p.goto(link);p.locator('#board .tile').first.wait_for()
   assert snapshot()==before and board()==saved
   press('#play-shared')
   assert board()==expected and snapshot()==before
   assert 'Unsaved' in p.locator('#mode-info').inner_text()
   move();assert board()!=expected and snapshot()==before
   press('#return-shared');assert board()==saved and snapshot()==before
   # Reject expired, impossible, duplicate, and extra values; do not copy input or leak identifiers.
   for suffix in ['?daily=2026-12-22','?daily=2026-02-30','?daily=2026-12-23&daily=2026-12-23','?daily=%3Cscript%3E']:
    p.goto(url+suffix);p.locator('#board .tile').first.wait_for()
    assert not p.locator('#play-shared').is_visible() and snapshot()==before
    assert 'invalid or no longer current' in p.locator('#share-note').inner_text()
   p.goto(link);press('#play-shared')
   assert board()==expected
   p.clock.set_fixed_time(datetime(2026,12,24,tzinfo=timezone.utc))
   move();assert board()!=expected and snapshot()==before # in-progress invite stays on original gate
   assert not errors and not egress,(errors,egress)
   assert c.cookies()==[] and p.evaluate('document.documentElement.scrollWidth')<=p.viewport_size['width']+2
   print(('mobile touch' if mobile else 'desktop pointer')+': deterministic fresh invite, exact saved board and stats isolation, stale/malformed rejection, UTC rollover, no egress/cookies, responsive width PASS')
   c.close()
  browser.close()
 server.shutdown()
if __name__=='__main__':main()
