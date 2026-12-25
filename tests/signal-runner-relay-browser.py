"""Real keyboard/touch regression for the local Relay Series; no state injection."""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright,expect
import json,os,time
ROOT=Path(__file__).resolve().parents[1]/'public'
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self'; worker-src 'none'; base-uri 'none'; form-action 'none'")
  super().end_headers()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=ROOT));Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_port}'
patterns=[[1,0,2,1,2,0],[0,2,1,0,1,2],[2,0,1,2,1,0],[0,1,2,2,0,1],[2,1,0,2,0,1]]
def perf(q):
 return q.evaluate("""()=>new Promise(resolve=>{const a=[];let prior=null;function tick(t){if(prior!==null)a.push(t-prior);prior=t;if(a.length<30)requestAnimationFrame(tick);else{a.sort((a,b)=>a-b);resolve({medianMs:Math.round(a[15]*10)/10,p95Ms:Math.round(a[28]*10)/10})}}requestAnimationFrame(tick)})""")
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
 for mobile in (False,True):
  q=b.new_page(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 850},has_touch=mobile,is_mobile=mobile,reduced_motion='reduce' if mobile else 'no-preference');err=[];out=[];q.on('pageerror',lambda e:err.append(str(e)));q.on('request',lambda r:out.append(r.url) if not r.url.startswith(origin) and not r.url.startswith('data:') else None)
  # Observe native Web Audio calls/state without replacing the real engine or its audio output.
  q.add_init_script("""(()=>{const Native=window.AudioContext;const probe=window.audioProbe={contexts:[],sources:0,active:0,max:0};if(!Native)return;window.AudioContext=class extends Native{constructor(...a){super(...a);probe.contexts.push(this)}createBufferSource(){const n=super.createBufferSource();const start=n.start.bind(n),disconnect=n.disconnect.bind(n);let active=false;n.start=(...a)=>{start(...a);probe.sources++;probe.active++;active=true;probe.max=Math.max(probe.max,probe.active)};n.disconnect=(...a)=>{disconnect(...a);if(active){active=false;probe.active--}};return n}}})()""")
  q.goto(origin+'/universe/signal-runner.html');press=lambda el:el.tap() if mobile else el.click()
  q.locator('#pace').select_option('untimed');press(q.locator('#start'))
  expect(q.locator('#sound')).to_have_attribute('aria-pressed','false')
  assert q.evaluate('audioProbe.contexts.length')==0
  press(q.locator('#sound'));expect(q.locator('#sound')).to_have_attribute('aria-pressed','true')
  q.wait_for_function("()=>audioProbe.contexts.length===1 && audioProbe.contexts[0].state==='running'")
  bounds=q.locator('[data-lane="1"]').bounding_box();assert bounds['height']>=44 and bounds['y']+bounds['height']<=q.viewport_size['height'],bounds
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert q.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")==mobile
  q.locator('#start').focus()
  lane=1
  def move(target):
   global lane
   if mobile:press(q.locator(f'[data-lane="{target}"]'))
   else:
    for _ in range(abs(target-lane)):q.keyboard.press('ArrowRight' if target>lane else 'ArrowLeft')
   lane=target;expect(q.locator(f'[data-lane="{target}"]')).to_have_attribute('aria-pressed','true')
  for row,target in enumerate(patterns[0]):
   expect(q.locator('#cue')).to_contain_text(f'Relay {row+1} of 6')
   move(target)
   if row==2 and os.getenv('SIGNAL_SHOTS'):q.screenshot(path=Path(os.getenv('SIGNAL_SHOTS'))/f'after-{mobile}.png')
   press(q.locator('#lock'))
   expect(q.locator('#signal-count')).to_have_text(f'{row+1} / 6')
   expect(q.locator('#chain-count')).to_have_text('×'+str(row+1))
  expect(q.locator('#status')).to_contain_text('6/6 signals, 0 hits')
  expect(q.locator('#best')).to_contain_text('6/6 signals · 0 hits · ×6 chain')
  assert len(q.evaluate('ArchitectProgress.read().ids'))==4
  assert q.evaluate('audioProbe.sources')==6
  # A second run deliberately hits interference. Chain and shield must reset from actual input.
  press(q.locator('#start'));lane=1
  for row,target in enumerate(patterns[0][:3]):
   hazard=(target+1+(row%2))%3;move(hazard);press(q.locator('#lock'))
   expect(q.locator('#shield-count')).to_have_text(f'{2-row} / 3')
  expect(q.locator('#status')).to_contain_text('Signal lost after three hits')
  expect(q.locator('#chain-count')).to_have_text('×0');expect(q.locator('#best')).to_contain_text('6/6 signals')
  assert len(q.evaluate('ArchitectProgress.read().ids'))==4
  assert q.evaluate('audioProbe.sources')==9
  press(q.locator('#sound'));expect(q.locator('#sound')).to_have_attribute('aria-pressed','false')
  q.wait_for_function("()=>audioProbe.contexts[0].state==='suspended' && audioProbe.active===0")
  # Timed mode stays independent from untimed records. Observe real animation and pause freeze.
  q.locator('#pace').select_option('timed');expect(q.locator('#best')).to_contain_text('no completed run')
  press(q.locator('#start'));lane=1
  expect(q.locator('#cue')).to_contain_text('Relay 1 of 6')
  initial=q.locator('#course').evaluate('c=>c.toDataURL()');q.wait_for_timeout(180);assert initial!=q.locator('#course').evaluate('c=>c.toDataURL()')
  stats=perf(q);press(q.locator('#pause'));expect(q.locator('#pause')).to_have_text('Resume')
  frozen=q.locator('#course').evaluate('c=>c.toDataURL()');status=q.locator('#cue').inner_text();q.wait_for_timeout(300)
  assert frozen==q.locator('#course').evaluate('c=>c.toDataURL()') and q.locator('#cue').inner_text()==status
  press(q.locator('#pause'))
  for row,target in enumerate(patterns[0]):
   expect(q.locator('#cue')).to_contain_text(f'Relay {row+1} of 6',timeout=7000)
   move(target)
  expect(q.locator('#status')).to_contain_text('6/6 signals, 0 hits',timeout=7000)
  expect(q.locator('#best')).to_contain_text('6/6 signals · 0 hits · ×6 chain')
  assert len(q.evaluate('ArchitectProgress.read().ids'))==4 and not err and not out,(err,out)
  assert q.evaluate('audioProbe.sources')==9
  assert q.evaluate('audioProbe.contexts.length')==1 and q.evaluate('audioProbe.max')==1
  press(q.locator('#sound'));q.wait_for_function("()=>audioProbe.contexts[0].state==='running'")
  assert q.evaluate('audioProbe.contexts.length')==1
  privacy=q.evaluate("({local:Object.keys(localStorage),session:sessionStorage.length,cookies:document.cookie,media:document.querySelectorAll('audio,video').length})")
  assert privacy=={'local':['lityfied.architect-progress.v1'],'session':0,'cookies':'','media':0},privacy
  print('PASS',json.dumps({'mobile':mobile,'laneY':round(bounds['y']),'laneHeight':bounds['height'],'untimed_and_timed':'6/6, 0 hits, chain 6','loss':'3 hits, shield 0, no new objectives','pause':'canvas and cue stable','raf':stats,'audio':'actual 1 context, 9 effects, explicit mute/resume, no muted effects','outside':len(out),'errors':len(err)}),flush=True)
  q.reload();assert q.evaluate('audioProbe.contexts.length')==0;expect(q.locator('#sound')).to_have_attribute('aria-pressed','false');expect(q.locator('#best')).to_contain_text('no completed run');assert len(q.evaluate('ArchitectProgress.read().ids'))==4
  q.close()
 q=b.new_page(viewport={'width':320,'height':720},has_touch=True,is_mobile=True)
 q.goto(origin+'/universe/signal-runner.html');assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
 q.locator('#pace').select_option('untimed');q.locator('#start').tap();assert all(e.bounding_box()['height']>=44 for e in q.locator('.lanes button,.actions button').all());assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1');print('PASS 320px, no overflow and all lane targets ≥44px',flush=True)
 b.close()
srv.shutdown()
