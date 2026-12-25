"""Real desktop/mobile solo racing, no network, local opt-in bests and input overlap."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import os,re
root=Path(__file__).resolve().parents[1]/'public'
class H(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/arcade/play/fog-drift':
   self.send_response(302);self.send_header('Location','/universe/games/fog-drift/index.html');self.end_headers();return
  super().do_GET()
 def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=root));Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
route=origin+'/arcade/play/fog-drift'
key='lityfied.fog-drift.records.v1'
def num(s):return int(re.sub(r'[^0-9]','',s))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
 for mobile in (False,True):
  c=b.new_context(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
  q=c.new_page();errors=[];outside=[];q.on('pageerror',lambda e:errors.append(str(e)));q.on('request',lambda r:outside.append(r.url) if not r.url.startswith(origin) else None)
  def press(loc):loc.tap() if mobile else loc.click()
  q.goto(route);expect(q.locator('#race')).to_have_attribute('data-render-mode','webgl2',timeout=25000)
  expect(q.locator('#best-score')).to_have_text('0 pts');expect(q.locator('#run-distance')).to_have_text('0 / 2400 m')
  primary=q.locator('.controls').bounding_box();assert primary['y']>=0 and primary['y']+primary['height']<= (844 if mobile else 900),primary
  assert q.evaluate("localStorage.getItem('"+key+"')") is None
  press(q.locator('#restart'));expect(q.locator('#circuit')).to_be_disabled();expect(q.locator('#combo')).to_have_text('×2',timeout=10000)
  expect(q.locator('#race-event')).to_contain_text('SHARD +100')
  expect(q.locator('#distance-progress')).not_to_have_js_property('value',0)
  right=q.locator('[data-action=right]');boost=q.locator('[data-action=boost]')
  if mobile:
   right.scroll_into_view_if_needed();boost.scroll_into_view_if_needed();rb=right.bounding_box();bb=boost.bounding_box()
   assert all(box['y']>=0 and box['y']+box['height']<=844 for box in [rb,bb])
   pos=lambda box,i:{'x':box['x']+box['width']/2,'y':box['y']+box['height']/2,'id':i}
   cdp=c.new_cdp_session(q);pt=[pos(rb,1),pos(bb,2)]
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pt[0]]});cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':pt})
   expect(right).to_have_class(re.compile(r'\bactive\b'));expect(boost).to_have_class(re.compile(r'\bactive\b'));q.wait_for_timeout(500)
   q.wait_for_function("()=>document.querySelector('#boost').value<95",timeout=5000)
   cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
   expect(right).not_to_have_class(re.compile(r'\bactive\b'));expect(boost).not_to_have_class(re.compile(r'\bactive\b'));cdp.detach()
  else:
   q.keyboard.down('ArrowRight');q.keyboard.down('Shift');expect(right).to_have_class(re.compile(r'\bactive\b'));expect(boost).to_have_class(re.compile(r'\bactive\b'));q.wait_for_timeout(500)
   q.wait_for_function("()=>document.querySelector('#boost').value<95",timeout=5000)
   q.keyboard.up('Shift');expect(boost).not_to_have_class(re.compile(r'\bactive\b'));expect(right).to_have_class(re.compile(r'\bactive\b'));q.keyboard.up('ArrowRight')
  press(q.locator('#pause'));d=q.locator('#run-distance').inner_text();t=q.locator('#run-clock').inner_text();q.wait_for_timeout(300);assert (d,t)==(q.locator('#run-distance').inner_text(),q.locator('#run-clock').inner_text())
  press(q.locator('#pause'));expect(q.locator('#run-distance')).not_to_have_text(d)
  # Drive deliberately off course; a real end-of-race result—not an injected score.
  if mobile:
   right.scroll_into_view_if_needed();box=right.bounding_box();cdp=c.new_cdp_session(q);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pos(box,1)]})
  else:q.keyboard.down('ArrowRight')
  expect(q.locator('#message')).to_contain_text('The veil caught you',timeout=25000)
  if mobile:cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});cdp.detach()
  else:q.keyboard.up('ArrowRight')
  expect(q.locator('#message')).to_contain_text('Personal best!')
  score=int(q.locator('#score').inner_text());expect(q.locator('#best-score')).to_have_text(f'{score:,} pts')
  expect(q.locator('#best-detail')).to_contain_text('no clear yet');expect(q.locator('#circuit')).to_be_enabled()
  assert score>=100 and q.evaluate("localStorage.getItem('"+key+"')") is None
  press(q.locator('.record-settings summary'));press(q.locator('#remember-records'));expect(q.locator('#record-status')).to_contain_text('remembered')
  saved=q.evaluate("JSON.parse(localStorage.getItem('"+key+"'))");assert saved['version']==1 and saved['records']['night']['score']==score
  q.reload();expect(q.locator('#best-score')).to_have_text(f'{score:,} pts');expect(q.locator('#remember-records')).to_be_checked()
  # Harder choices are real distinct rules; score does not leak between courses.
  q.select_option('#circuit','veil');expect(q.locator('#run-distance')).to_have_text('0 / 3200 m');expect(q.locator('#best-score')).to_have_text('0 pts')
  press(q.locator('#restart'));expect(q.locator('#distance-progress')).to_have_js_property('max',3200);expect(q.locator('#circuit')).to_be_disabled()
  press(q.locator('#pause'));expect(q.locator('#pause')).to_have_text('Resume')
  # Clear personal records and revoke persistence while preserving gameplay.
  if not q.locator('.record-settings').evaluate('e=>e.open'):press(q.locator('.record-settings summary'))
  press(q.locator('#clear-records'));expect(q.locator('#record-status')).to_have_text('Personal results cleared.');assert q.evaluate("localStorage.getItem('"+key+"')") is None
  q.reload();expect(q.locator('#best-score')).to_have_text('0 pts');expect(q.locator('#remember-records')).not_to_be_checked()
  q.select_option('#circuit','mirage');expect(q.locator('#run-distance')).to_have_text('0 / 2800 m');expect(q.locator('#best-score')).to_have_text('0 pts')
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1') and not outside and not errors,(outside,errors)
  if os.environ.get('FOG_SHOTS'):q.screenshot(path=os.environ['FOG_SHOTS']+('/mobile.png' if mobile else '/desktop.png'))
  print('PASS', 'mobile touch' if mobile else 'desktop keyboard','real shard feedback, simultaneous inputs, pause progress, actual wipeout personal best, no pre-consent storage, opt-in reload, independent expert and hard circuits, clear/revoke, zero external requests/errors',flush=True)
  c.close()
 b.close()
server.shutdown()
