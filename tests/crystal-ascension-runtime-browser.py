"""Real gameplay, touch/keyboard, bounded visuals, optional nonmusical Web Audio."""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import os,re,json
root=Path(__file__).resolve().parents[1]/'public'
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
http=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=root));Thread(target=http.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{http.server_port}'
def raf_samples(q):
 return q.evaluate("""()=>new Promise(resolve=>{const a=[];let last=null;function tick(t){if(last!==null)a.push(t-last);last=t;if(a.length<40)requestAnimationFrame(tick);else{a.sort((x,y)=>x-y);resolve({samples:a.length,medianMs:Math.round(a[20]*10)/10,p95Ms:Math.round(a[38]*10)/10});}}requestAnimationFrame(tick);})""")
def center(b,i=1):return {'x':b['x']+b['width']/2,'y':b['y']+b['height']/2,'id':i}
def count_audio(q):return q.evaluate('window.qaAudio')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
 for mobile in (False,True):
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile,reduced_motion='reduce' if mobile else 'no-preference')
  c.add_init_script("""(()=>{window.qaAudio={noise:0,oscillator:0};const ac=window.AudioContext||window.webkitAudioContext;if(ac){for(const [name,key] of [['createBufferSource','noise'],['createOscillator','oscillator']]){const original=ac.prototype[name];ac.prototype[name]=function(...args){window.qaAudio[key]++;return original.apply(this,args)}}}})()""")
  q=c.new_page();errors=[];outside=[];q.on('pageerror',lambda e:errors.append(str(e)));q.on('request',lambda r:outside.append(r.url) if not r.url.startswith(origin) and not r.url.startswith('data:') else None)
  def press(loc):loc.tap() if mobile else loc.click()
  q.goto(origin+'/games/crystal-awakening/index.html');expect(q.locator('.tile')).to_have_count(49)
  press(q.locator('#mute'));expect(q.locator('#mute')).to_have_text('Sound on');expect(q.locator('#music')).to_have_text('Music off')
  firstAudio=count_audio(q)['noise'];press(q.locator('#hint'));pair=q.locator('.tile.suggest').evaluate_all('(els)=>els.map(e=>Number(e.dataset.pos))')
  assert pair==[31,32],pair
  first=q.locator('[data-pos="31"]');second=q.locator('[data-pos="32"]')
  before=int(q.locator('#moves').inner_text())
  if mobile:
   first.scroll_into_view_if_needed();a=center(first.bounding_box());e=center(second.bounding_box());cdp=c.new_cdp_session(q);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[a]});cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[e]});cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});cdp.detach()
  else:first.focus();q.keyboard.press('Shift+ArrowRight')
  expect(q.locator('#moves')).to_have_text(str(before-1));expect(q.locator('#combo-feedback')).to_contain_text('3× CASCADE · +117 radiance');expect(q.locator('#combo-visit')).to_have_text('Best cascade this visit: 3×');expect(q.locator('#combo-score')).to_have_text('Radiance +117')
  assert count_audio(q)['noise']>firstAudio and count_audio(q)['oscillator']==0,count_audio(q)
  if os.getenv('ARCADE_RUNTIME_SHOTS'):q.locator('.board-wrap').screenshot(path=os.environ['ARCADE_RUNTIME_SHOTS']+('/crystal-cascade-mobile.png' if mobile else '/crystal-cascade-desktop.png'))
  motion=q.locator('.tile .gem').first
  if mobile:expect(motion).to_have_css('animation-name','none')
  # The next real swap can happen immediately, not after a cosmetic animation lock.
  if mobile:press(first);press(second)
  else:first.focus();q.keyboard.press('Shift+ArrowRight')
  expect(q.locator('#moves')).to_have_text(str(before-2));expect(q.locator('#combo-score')).to_have_text('Radiance +79');expect(q.locator('#combo-visit')).to_have_text('Best cascade this visit: 3×')
  perf=raf_samples(q);expect(q.locator('#combo-feedback')).to_be_hidden(timeout=4000)
  press(q.locator('#mute'));expect(q.locator('#mute')).to_have_text('Sound off');off=count_audio(q)['noise']
  press(q.locator('#hint'));pair=q.locator('.tile.suggest').evaluate_all('(els)=>els.map(e=>Number(e.dataset.pos))')
  if mobile:
   for i in pair:press(q.locator(f'[data-pos="{i}"]'))
  else:q.locator(f'[data-pos="{pair[0]}"]').focus();q.keyboard.press('Shift+'+{1:'ArrowRight',-1:'ArrowLeft',7:'ArrowDown',-7:'ArrowUp'}[pair[1]-pair[0]])
  expect(q.locator('#moves')).to_have_text(str(before-3));assert count_audio(q)['noise']==off and count_audio(q)['oscillator']==0
  press(q.locator('#pause'));expect(q.locator('#pause-cover')).to_be_visible();expect(q.locator('#combo-feedback')).to_be_hidden()
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1') and not errors and not outside
  print('PASS Crystal','mobile touch swipe' if mobile else 'desktop keyboard','real +117 3-chain, immediate +79 second swap, independent mute, reduced motion where requested, pause, fixed visual expiry; RAF sample',perf,flush=True)
  if os.getenv('ARCADE_RUNTIME_SHOTS'):q.screenshot(path=os.environ['ARCADE_RUNTIME_SHOTS']+('/crystal-mobile.png' if mobile else '/crystal-desktop.png'))
  q.goto(origin+'/lityfied-gaming-arcade/illusion-breaker-ascension.html');press(q.locator('#sound'));expect(q.locator('#sound')).to_have_text('Sound on')
  assert count_audio(q)['noise']>0 and count_audio(q)['oscillator']==0
  press(q.locator('#start'));expect(q.locator('#hud')).to_contain_text('Glass Market')
  def player():
   return q.locator('#game').evaluate("""c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0,x=0,y=0;for(let i=0;i<d.length;i+=4)if(d[i]===106&&d[i+1]===246&&d[i+2]===227){n++;x+=(i/4)%c.width;y+=Math.floor((i/4)/c.width)}return n?{x:x/n,y:y/n}:null}""")
  q.wait_for_timeout(120);initial=player();assert initial,initial
  if mobile:
   right=q.locator('[data-key="TouchRight"]');jump=q.locator('[data-key="Space"]');right.scroll_into_view_if_needed();jump.scroll_into_view_if_needed()
   rb,jb=center(right.bounding_box(),1),center(jump.bounding_box(),2);cdp=c.new_cdp_session(q);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[rb]});q.wait_for_timeout(40);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[rb,jb]});q.wait_for_timeout(160)
   moved=player();cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});cdp.detach()
  else:q.keyboard.down('ArrowRight');q.wait_for_timeout(40);q.keyboard.press('Space');q.wait_for_timeout(160);moved=player();q.keyboard.up('ArrowRight')
  assert moved and moved['x']>initial['x']+10 and moved['y']<initial['y']-10,(initial,moved)
  # Fresh room. Fight a real Shade in range; no engine state injection.
  if mobile and not q.locator('#play-options').evaluate('e=>e.open'):press(q.locator('#play-options summary'))
  press(q.locator('#start'));q.wait_for_timeout(110)
  if mobile:
   right=q.locator('[data-key="TouchRight"]');right.scroll_into_view_if_needed();rb=center(right.bounding_box());cdp=c.new_cdp_session(q);cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[rb]});q.wait_for_timeout(300);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});cdp.detach()
  else:q.keyboard.down('ArrowRight');q.wait_for_timeout(300);q.keyboard.up('ArrowRight')
  q.wait_for_timeout(160)
  if mobile:press(q.locator('[data-key="KeyJ"]'));q.wait_for_timeout(125);press(q.locator('[data-key="KeyK"]'))
  else:q.keyboard.press('j');q.wait_for_timeout(125);q.keyboard.press('k')
  expect(q.locator('#combo-best')).to_contain_text('2',timeout=5000)
  expect(q.locator('#combat-feedback')).to_contain_text('DAMAGE',timeout=5000)
  assert count_audio(q)['noise']>1 and count_audio(q)['oscillator']==0
  if os.getenv('ARCADE_RUNTIME_SHOTS'):q.screenshot(path=os.environ['ARCADE_RUNTIME_SHOTS']+('/ascension-combo-mobile.png' if mobile else '/ascension-combo-desktop.png'))
  perf=raf_samples(q)
  press(q.locator('#pause'));expect(q.locator('#pause')).to_have_text('Continue')
  paused_hud=q.locator('#hud').inner_text()
  # The button changes synchronously; the first paused render is intentionally
  # scheduled on rAF and draws the overlay over the last interpolated frame.
  # Wait for actual browser paints, not a guessed sleep before the snapshot.
  q.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
  canvas=q.locator('#game')
  assert canvas.evaluate('c=>Array.from(c.getContext("2d").getImageData(265,177,1,1).data)')==[23,12,39,255], 'Pause overlay was not painted'
  hud=q.locator('#hud').inner_text();image=canvas.evaluate('c=>c.toDataURL()')
  assert paused_hud==hud, 'Simulation HUD changed while painting the paused overlay'
  q.wait_for_timeout(300)
  expect(q.locator('#pause')).to_have_text('Continue')
  assert hud==q.locator('#hud').inner_text(), 'Paused simulation HUD changed'
  assert image==canvas.evaluate('c=>c.toDataURL()'), 'Paused canvas changed after the overlay rendered'
  press(q.locator('#sound'));expect(q.locator('#sound')).to_have_text('Sound off');off=count_audio(q)['noise']
  press(q.locator('#pause'));expect(q.locator('#pause')).to_have_text('Pause')
  if mobile:press(q.locator('[data-key="KeyQ"]'))
  else:q.keyboard.press('q')
  expect(q.locator('#note')).to_contain_text('Illusion Break');assert count_audio(q)['noise']==off and count_audio(q)['oscillator']==0
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1') and not outside and not errors,(outside,errors)
  print('PASS Ascension','mobile simultaneous touch' if mobile else 'desktop keyboard','actual movement+jump, light/heavy combo damage and room best, independent mute, pause freezes, reveal; RAF sample',perf,flush=True)
  if os.getenv('ARCADE_RUNTIME_SHOTS'):q.screenshot(path=os.environ['ARCADE_RUNTIME_SHOTS']+('/ascension-mobile.png' if mobile else '/ascension-desktop.png'))
  c.close()
 b.close()
http.shutdown()
