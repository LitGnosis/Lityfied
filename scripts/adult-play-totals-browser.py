"""Browser QA for the featured adult game routes, optional totals, and gameplay saves."""
import os, threading
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(Path(__file__).resolve().parents[1]/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 for mobile in (False,True):
  c=browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1440,'height':900},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
  p=c.new_page();errors=[];external=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else (external.append(r.request.url),r.abort()))
  def press(sel):
   l=p.locator(sel).first
   (l.tap if mobile else l.click)()
  def wait_x(x):
   for _ in range(100):
    if int(p.locator('#stage').get_attribute('data-player-x'))>=x:return
    p.wait_for_timeout(20)
   raise AssertionError('Player did not reach '+str(x))
  p.goto(origin+'/universe/arcade.html')
  assert p.locator('#continuum-games>article h3').all_text_contents()[:3]==['Crystal Awakening','Illusion Breaker: Ascension','Seven Gates: Reborn']
  for slug,url,start in [('ascension','/lityfied-gaming-arcade/illusion-breaker-ascension.html','#start'),('seven-gates','/games/seven-gates-reborn/index.html','#play')]:
   p.goto(origin+url)
   key='lityfied.adult.'+slug+'.totals.v1'
   data=lambda:p.evaluate('(key)=>JSON.parse(localStorage.getItem(key))',key)
   details=p.locator('[data-adult-play-totals]')
   assert data() is None
   # First actual play works without optional stats.
   press(start);assert data() is None
   p.reload()
   press('[data-adult-play-totals] summary')
   press('[data-adult-play-totals] input')
   assert data()=={'enabled':True,'starts':0,'saves':0}
   press(start)
   assert data()['starts']==1
   if slug=='ascension':
    assert data()['saves']==1
    press('#pause')
    p.reload();assert p.locator('#resume').is_enabled()
    press('#resume');assert data()['starts']==2 and data()['saves']==2
    press('#pause')
   else:
    # Move toward first shard, jump over the gap with actual device inputs.
    p.wait_for_timeout(220)
    if mobile:
     cd=c.new_cdp_session(p)
     right=p.locator('[data-input=right]');jump=p.locator('[data-input=jump]')
     right.scroll_into_view_if_needed()
     r,j=right.bounding_box(),jump.bounding_box()
     rp={'x':r['x']+r['width']/2,'y':r['y']+r['height']/2,'id':1}
     jp={'x':j['x']+j['width']/2,'y':j['y']+j['height']/2,'id':2}
     cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[rp]})
     wait_x(117)
     cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[rp,jp]})
     p.wait_for_timeout(100)
     cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[rp]})
     wait_x(254)
     cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
     cd.detach()
    else:
     p.locator('#view').focus();p.keyboard.down('ArrowRight')
     wait_x(117)
     p.keyboard.press('Space')
     wait_x(254)
     p.keyboard.up('ArrowRight')
    p.wait_for_timeout(900)
    assert p.locator('#shards').text_content()=='1 shards',p.locator('#notice').text_content()
    assert data()['saves']>=1
    p.reload();assert p.locator('#shards').text_content()=='1 shards'
   if not details.get_attribute('open'):press('[data-adult-play-totals] summary')
   press('[data-adult-play-totals] button')
   assert data()=={'enabled':True,'starts':0,'saves':0}
   press('[data-adult-play-totals] input')
   assert data() is None
   p.reload();assert data() is None
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   print(f'PASS {slug} {mobile=}: opt-in, actual start and save, reload, independent totals clear/disable, width',flush=True)
  assert not errors and not external and not c.cookies(),(errors,external,c.cookies())
  c.close()
 browser.close()
server.shutdown()
