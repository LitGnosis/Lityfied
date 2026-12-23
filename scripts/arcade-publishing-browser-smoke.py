"""Real browser QA for the public adult game pages, no analytics or provider calls."""
import os,sys,threading,io
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
def main():
 capture='--capture' in sys.argv
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT/'public')))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 origin=f'http://127.0.0.1:{server.server_port}'
 def screenshot(locator,name):
  if capture:
   from PIL import Image
   image=Image.open(io.BytesIO(locator.screenshot()));image.thumbnail((900,680))
   image.save(ROOT/'public/universe/assets/gameplay'/name,quality=76)
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  for mobile in (False,True):
   c=b.new_context(viewport={'width':390,'height':844} if mobile else {'width':1440,'height':900},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
   p=c.new_page();errors=[];egress=[];failed=[]
   p.on('pageerror',lambda ex:errors.append(str(ex)))
   p.on('request',lambda r:egress.append(r.url) if not r.url.startswith(origin) else None)
   p.on('response',lambda r:failed.append(r.url) if r.status>=400 and 'favicon' not in r.url else None)
   def tap(loc):
    if isinstance(loc,str):loc=p.locator(loc)
    (loc.tap if mobile else loc.click)();p.wait_for_timeout(100)
   def nav(path):
    assert p.goto(origin+path).status==200
   for locale in ('','-es','-pt-br'):
    nav('/universe/lantern-signal'+locale+'.html')
    first=p.locator('#board button').first;first.wait_for()
    initial=first.get_attribute('aria-label')
    tap('#reverse');assert p.locator('#reverse').get_attribute('aria-pressed')=='true'
    tap(first);assert first.get_attribute('aria-label')!=initial
    tap('#reverse');tap(first);assert first.get_attribute('aria-label')==initial
    tap('#reset')
    for level in range(4):
     p.locator('#levels').select_option(str(level))
     plan=p.evaluate("()=>[...tiles.values()].filter(t=>t.type==='wire').map(t=>({r:t.r,c:t.c,mask:t.mask,answer:t.answer,size:LEVELS[levelIndex].size}))")
     for t in plan:
      mask=t['mask']
      for _ in range(4):
       if mask==t['answer']:break
       tap(p.locator('#board').locator(':scope > *').nth(t['r']*t['size']+t['c']))
       mask=((mask<<1)&15)|(mask>>3)
     assert 'good' in p.locator('#status').get_attribute('class'),(locale,level)
     if not mobile and not locale and level==2:screenshot(p.locator('#board'),'lantern-signal.webp')
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
    assert p.evaluate('localStorage.length')==0
    print(('mobile' if mobile else 'desktop')+' Lantern '+(locale or 'en')+': reversible rotation and four real solutions PASS',flush=True)
   nav('/games/seven-gates-reborn/index.html')
   tap('#play');p.wait_for_function("document.querySelector('#stage').dataset.state==='playing'")
   initial=int(p.locator('#stage').get_attribute('data-player-x'))
   if mobile:
    # Real held touch pointer on Right.
    box=p.locator('[data-input=right]').bounding_box();x=box['x']+box['width']/2;y=box['y']+box['height']/2
    cd=c.new_cdp_session(p);cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]});p.wait_for_timeout(170);cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});cd.detach()
   else:
    p.locator('#view').focus();p.keyboard.down('ArrowRight');p.wait_for_timeout(170);p.keyboard.up('ArrowRight')
   assert int(p.locator('#stage').get_attribute('data-player-x'))>initial
   if not mobile:screenshot(p.locator('#view'),'seven-gates-reborn.webp')
   tap('#pause');assert p.locator('#stage').get_attribute('data-state')=='paused'
   # A synthetic legacy checkpoint exercises UI recovery, not proof the full campaign was played.
   p.evaluate("localStorage.setItem('lityfied.seven-gates-reborn.v1',JSON.stringify({completed:1,collected:['1a','1b'],upgrades:{ward:0,stride:0,flame:0}}))")
   p.reload();assert 'Gate 2' in p.locator('#chapter').inner_text()
   assert 'Saved locally' in p.locator('#save-state').inner_text() and '1 / 7' in p.locator('#save-state').inner_text()
   p.once('dialog',lambda d:d.dismiss());tap('#reset-progress');assert '1 / 7' in p.locator('#save-state').inner_text()
   p.once('dialog',lambda d:d.accept());tap('#reset-progress');assert '0 / 7' in p.locator('#save-state').inner_text() and 'Gate 1' in p.locator('#chapter').inner_text()
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   print(('mobile' if mobile else 'desktop')+' Seven Gates: real movement, pause, persisted fixture resume and reset confirmation PASS',flush=True)
   nav('/lityfied-gaming-arcade/illusion-breaker-ascension.html')
   # The checkpoint is produced by a real start, not a fixture.
   tap('#start');p.wait_for_function("!document.querySelector('#objective').hidden")
   assert 'Story saved: Glass Market' in p.locator('#save-state').text_content()
   p.reload();assert p.locator('#resume').is_enabled()
   tap('#resume');assert 'Glass Market' in p.locator('#hud').inner_text()
   tap('#pause');assert p.locator('#pause').inner_text()=='Continue'
   tap('#pause');assert p.evaluate("document.activeElement.id==='game'")
   enabled=p.evaluate('document.fullscreenEnabled')
   tap('#fullscreen')
   if enabled:
    p.wait_for_function('!!document.fullscreenElement')
    assert p.locator('#fullscreen').get_attribute('aria-pressed')=='true'
    tap('#fullscreen');p.wait_for_function('!document.fullscreenElement')
   else:assert 'unavailable' in p.locator('#note').inner_text()
   p.evaluate("localStorage.setItem('lityfied.ascension.campaign.checkpoint.v2',JSON.stringify([0.5,9,0]))")
   p.reload();assert p.locator('#resume').is_disabled() and 'No story checkpoint' in p.locator('#save-state').text_content()
   assert not errors and not egress and not failed,(errors,egress,failed)
   assert c.cookies()==[]
   print(('mobile' if mobile else 'desktop')+' Ascension: real room saved, reload resume, pause-focus, fullscreen '+('entered/exited' if enabled else 'fallback')+', invalid checkpoint rejected PASS',flush=True)
   c.close()
  b.close()
 server.shutdown()
if __name__=='__main__':main()
