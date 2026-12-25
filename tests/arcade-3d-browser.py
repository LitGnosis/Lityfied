"""Real browser 3D/Fallback, existing controls, no external requests/cost."""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import os,json
ROOT=Path(__file__).resolve().parents[1]/'public'
CSP="default-src 'none';script-src 'self';style-src 'self';img-src 'self' data:;media-src 'self' blob:;connect-src 'none';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors *"
class H(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',CSP+(";frame-src 'self'" if self.path=='/embed-fixture' else ''))
  if self.path.endswith(('/game.js','/game-core.js')):self.send_header('Access-Control-Allow-Origin','*')
  super().end_headers()
 def do_GET(self):
  if self.path=='/fixture':
   data=b'<!doctype html><title>3D render fixture</title><canvas id="fog" width="960" height="540"></canvas><canvas id="aura" width="960" height="640"></canvas>'
   self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  if self.path=='/embed-fixture':
   data=b'<!doctype html><title>Embed fixture</title><iframe src="/universe/games/fog-drift/index.html" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe><iframe src="/universe/games/sovereign-aura/index.html" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe>'
   self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  super().do_GET()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=ROOT));Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']
def hold(page,locator,ms,relative_x=.5,until=None):
 box=locator.bounding_box();p={'x':box['x']+box['width']*relative_x,'y':box['y']+box['height']/2};cdp=page.context.new_cdp_session(page)
 cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[p]})
 try:
  if until:page.wait_for_function(until,timeout=10000)
  else:page.wait_for_timeout(ms)
 finally:cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});cdp.detach()
def measure(page):
 return page.evaluate("""()=>new Promise(resolve=>{const samples=[];let last=performance.now();function tick(t){samples.push(t-last);last=t;if(samples.length<28)requestAnimationFrame(tick);else{samples.shift();samples.sort((a,b)=>a-b);resolve({frames:samples.length,medianMs:Math.round(samples[Math.floor(samples.length/2)]*10)/10,p95Ms:Math.round(samples[Math.floor(samples.length*.95)]*10)/10});}}requestAnimationFrame(tick);})""")
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=args)
  # Verify actual Three.js geometry output/draw calls, not just a UI badge.
  fixture=browser.new_page();fixture.goto(origin+'/fixture')
  stats=fixture.evaluate("""async()=>{const m=await import('/universe/games/shared/three-game-renderer.mjs'),core=await import('/universe/games/sovereign-aura/game-core.js');const f=m.createFogDrift3D(document.querySelector('#fog')),a=m.createSovereignAura3D(document.querySelector('#aura'));if(!f||!a)throw Error('true WebGL2 unavailable');const ok=f.draw({distance:40,time:1,x:.2,fog:0,objects:[{z:62,lane:0,type:'shard',hit:false}],steering:1})&&a.draw({state:core.createMatch(),mode:'play',radius:core.radius,time:1,particles:[]});const fs=f.stats(),as=a.stats();if(!ok||fs.calls<10||as.calls<10||fs.triangles<100||as.triangles<100)throw Error('scene was not rendered');f.dispose();a.dispose();return {fog:fs,aura:as,disposed:!f.stats().active&&!a.stats().active};}""")
  assert stats['disposed'];print('PASS actual WebGL2 triangle and draw-call proof',json.dumps(stats),flush=True);fixture.close()
  for mobile in [False,True]:
   context=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
   for slug,canvas_id in [('fog-drift','race'),('sovereign-aura','arena')]:
    page=context.new_page();errors=[];external=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:external.append(r.url) if not r.url.startswith(origin) else None)
    page.goto(origin+'/universe/games/'+slug+'/index.html')
    canvas=page.locator('#'+canvas_id);expect(canvas).to_have_attribute('data-render-mode','webgl2',timeout=20000)
    initial=canvas.evaluate('c=>c.toDataURL()')
    if slug=='fog-drift':
     page.locator('#restart').click()
     expect(page.locator('#score')).not_to_have_text('0',timeout=15000)
     # Observe the real consumption while the physical control is held,
     # not after release when the game intentionally regenerates the meter.
     spent="()=>document.querySelector('#boost').value<99"
     if mobile:hold(page,page.locator('[data-action=boost]'),500,until=spent)
     else:
      page.keyboard.down('Shift')
      try:page.wait_for_function(spent,timeout=10000)
      finally:page.keyboard.up('Shift')
     if mobile:hold(page,page.locator('[data-action=right]'),300)
     else:page.keyboard.down('ArrowRight');page.wait_for_timeout(300);page.keyboard.up('ArrowRight')
    else:
     page.locator('#start').click()
     if mobile:hold(page,page.locator('#stick .well'),350,.85)
     else:page.keyboard.down('ArrowRight');page.wait_for_timeout(350);page.keyboard.up('ArrowRight')
     if mobile:page.locator('#dash').tap()
     else:page.keyboard.press('Space')
     expect(page.locator('#dash')).to_contain_text('s',timeout=10000)
    assert canvas.evaluate('c=>c.toDataURL()')!=initial
    perf=measure(page);assert perf['frames']==27 and perf['medianMs']<500,perf
    if os.environ.get('ARCADE_3D_SCREENSHOTS'):canvas.screenshot(path='/tmp/lityfied-3d-games/'+slug+('-mobile' if mobile else '-desktop')+'.png')
    page.locator('#pause').click();score=page.locator('#score').inner_text();page.wait_for_timeout(300);assert page.locator('#score').inner_text()==score
    # Toggling is render-only and must not alter scores or paused simulation.
    page.locator('#view-mode').click();expect(canvas).to_have_attribute('data-render-mode','canvas2d');assert page.locator('#score').inner_text()==score
    page.locator('#view-mode').click();expect(canvas).to_have_attribute('data-render-mode','webgl2',timeout=20000);assert page.locator('#score').inner_text()==score
    # Sample the actual restart click after the registered game handler but
    # before the next animation frame can legitimately collect a nearby orb.
    page.evaluate("""()=>{window.restartSample=null;document.querySelector('#restart').addEventListener('click',()=>{window.restartSample={score:document.querySelector('#score').textContent,aura:document.querySelector('#aura')?.textContent,boost:document.querySelector('#boost')?.value,fog:document.querySelector('#fog')?.value}},{once:true})}""")
    page.locator('#restart').click()
    reset=page.evaluate('window.restartSample');assert reset and reset['score']=='0',reset
    if slug=='fog-drift':assert float(reset['boost'])>95 and float(reset['fog'])<3,reset
    else:assert reset['aura']=='12',reset
    page.locator('#pause').click()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors and not external,(errors,external)
    print('PASS', 'mobile' if mobile else 'desktop',slug,'3D input/motion, pause, 2D toggle, 3D recovery, restart score, no external; measured headless timing',json.dumps(perf),flush=True)
    page.close()
   context.close()
  # No WebGL2 capability: existing gameplay works normally with readable status.
  context=browser.new_context();page=context.new_page();page.add_init_script("const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return t==='webgl2'?null:original.call(this,t,...a)}")
  for slug,cid,start in [('fog-drift','race','#restart'),('sovereign-aura','arena','#start')]:
   page.goto(origin+'/universe/games/'+slug+'/index.html');expect(page.locator('#view-status')).to_contain_text('3D unavailable');expect(page.locator('#'+cid)).to_have_attribute('data-render-mode','canvas2d');page.locator(start).click();page.wait_for_timeout(300)
   assert page.locator('#'+cid).evaluate('c=>c.toDataURL().length>5000')
  print('PASS unavailable WebGL2 preserves actual playable Canvas2D output',flush=True);context.close()
  # Actual context loss on the separate GL canvas must preserve the race.
  context=browser.new_context();page=context.new_page()
  page.add_init_script("const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){const c=get.call(this,t,...a);if(t==='webgl2'&&c)window.testGL=c;return c}")
  page.goto(origin+'/universe/games/fog-drift/index.html');expect(page.locator('#race')).to_have_attribute('data-render-mode','webgl2');page.locator('#restart').click()
  page.evaluate("window.testGL.getExtension('WEBGL_lose_context').loseContext()")
  expect(page.locator('#race')).to_have_attribute('data-render-mode','canvas2d',timeout=10000)
  expect(page.locator('#view-status')).to_contain_text('3D renderer stopped');expect(page.locator('#score')).not_to_have_text('0',timeout=15000)
  print('PASS real WebGL context loss keeps local racing in 2D',flush=True);context.close()
  # Existing opaque-origin public embeds lack CORS for the new renderer
  # import, so retain the original functional Canvas2D fallback.
  page=browser.new_page();page.goto(origin+'/embed-fixture')
  for i,(cid,start) in enumerate([('race','#restart'),('arena','#start')]):
   frame=page.frame_locator('iframe').nth(i);expect(frame.locator('#view-status')).to_contain_text('3D unavailable',timeout=15000);expect(frame.locator('#'+cid)).to_have_attribute('data-render-mode','canvas2d');frame.locator(start).click();page.wait_for_timeout(350);assert frame.locator('#'+cid).evaluate('c=>c.toDataURL().length>5000')
  print('PASS existing opaque sandbox embeds retain working 2D compatibility',flush=True);page.close()
  browser.close()
finally:server.shutdown()
