"""Controlled browser observations and new restart/share-control checks.

No universal FPS or hardware claim; each measurement is page requestAnimationFrame
cadence on the QA host during a 2.4s sample and first rendered observable reset state.
Boundary Blitz is DOM-based, so its callbacks are not a game simulation FPS measure.
"""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright
import os, json, statistics
root=Path(__file__).resolve().parents[1]/'public'
slugs=['fog-drift','tower-of-illusions','boundary-blitz','sovereign-aura']
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  if self.path=='/arcade':
   self.send_response(302);self.send_header('Location','/universe/arcade.html');self.end_headers();return
  if self.path.startswith('/arcade/play/') and self.path.split('/')[-1] in slugs:
   self.send_response(302);self.send_header('Location','/universe/games/'+self.path.split('/')[-1]+'/index.html');self.end_headers();return
  try:super().do_GET()
  except (BrokenPipeError,ConnectionResetError):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
FPS="""async ()=>{const start=performance.now(),frames=[];let prev=start;await new Promise(done=>{function next(t){if(t-start<2400){frames.push(t-prev);prev=t;requestAnimationFrame(next)}else done()}requestAnimationFrame(next)});return {callbacks:frames.length,elapsed:prev-start,median:frames.sort((a,b)=>a-b)[Math.floor(frames.length/2)],slowFrames:frames.filter(dt=>dt>33.5).length}}"""
RESULT=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for name,opts in [('desktop',dict(viewport=dict(width=1280,height=900))),('phone-emulated',dict(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True))]:
  for slug in slugs:
   q=b.new_page(**opts);errors=[];q.on('pageerror',lambda e:errors.append(str(e)));q.goto(origin+'/arcade')
   assert q.locator('#continuum-games>article').count()==32 and q.locator('.arcade-family article').count()==2
   q.locator('#arcade-'+slug+' a.btn').first.click();assert q.url.endswith('/'+slug+'/index.html')
   if slug!='boundary-blitz' and q.evaluate('Boolean(document.documentElement.requestFullscreen&&document.exitFullscreen)'):
    location='.tools' if slug=='tower-of-illusions' else '.toolbar'
    full=q.locator(location).get_by_role('button',name='Fullscreen',exact=True)
    assert full.count()==1
    full.click();q.wait_for_function('()=>Boolean(document.fullscreenElement)',timeout=3000)
    q.locator(location).get_by_role('button',name='Exit fullscreen',exact=True).click()
    q.wait_for_function('()=>!document.fullscreenElement',timeout=3000)
   if slug=='fog-drift':q.click('#restart');ready="#score";condition="Number(document.querySelector('#score').textContent)<15"
   elif slug=='tower-of-illusions':q.click('#action');ready="#status";condition="document.querySelector('#level').textContent.includes('01')"
   elif slug=='boundary-blitz':q.click('#start');ready="#shield";condition="document.querySelector('#shield').textContent==='150 / 150'"
   else:q.click('#start');ready="#timer";condition="document.querySelector('#timer').textContent==='60'"
   timing=q.evaluate(FPS)
   if slug=='boundary-blitz':
    q.wait_for_function("()=>document.querySelector('#round').textContent.includes('Incoming tactic')")
    tactic=q.locator('#tactic').inner_text();card={'Guilt gambit':'clarify','False urgency':'verify','Scope expansion':'limit','Dismissive interruption':'redirect'}[tactic];q.locator('[data-card='+card+']').click()
    assert q.locator('#shield').inner_text()!='150 / 150'
   elif slug=='tower-of-illusions':
    # Coordinate marker used by existing mechanics browser tests. Verify position actually moved.
    pos="""()=>{const c=document.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let sum=0,n=0;for(let i=0;i<d.length;i+=4){if(d[i]===222&&d[i+1]===192&&d[i+2]===255){sum+=i/4%c.width;n++}}return sum/n}"""
    initial=q.evaluate(pos);q.keyboard.down('ArrowRight');q.wait_for_timeout(180);q.keyboard.up('ArrowRight');assert q.evaluate(pos)>initial+10
    condition="("+pos+")()<"+str(initial+4)
   elif slug=='fog-drift':assert int(q.locator('#score').inner_text())>=15
   else:assert int(q.locator('#timer').inner_text())<60
   q.evaluate("""()=>{window.restartMeasure=null;document.querySelector('#restart').addEventListener('click',()=>{let t=performance.now();function check(){if(EVAL_CONDITION){restartMeasure=performance.now()-t}else if(performance.now()-t<2000){requestAnimationFrame(check)}}requestAnimationFrame(check)},{capture:true,once:true})}""".replace("EVAL_CONDITION",condition))
   q.click('#restart');q.wait_for_function("()=>window.restartMeasure!==null",timeout=3000)
   result={'viewport':name,'game':slug,'raf_callbacks':timing['callbacks'],'raf_hz':round(1000*timing['callbacks']/timing['elapsed'],1),'median_interval_ms':round(timing['median'],1),'slow_intervals':timing['slowFrames'],'restart_observed_ms':round(q.evaluate('window.restartMeasure'),1)}
   print(json.dumps(result),flush=True);RESULT.append(result)
   if slug!='boundary-blitz':
    # R is a real restart shortcut, but a focused copy field must not trigger it.
    if slug=='tower-of-illusions':
     initial=q.evaluate(pos);q.keyboard.down('ArrowRight');q.wait_for_timeout(200);q.keyboard.up('ArrowRight');assert q.evaluate(pos)>initial+10
     q.locator('.arcade-share textarea').first.focus();old=q.evaluate(pos);q.keyboard.press('r');q.wait_for_timeout(70);assert q.evaluate(pos)>initial+10
     q.locator('body').click(position={'x':5,'y':5});q.keyboard.press('r');q.wait_for_function("()=>("+pos+")()<"+str(initial+4))
    elif slug=='fog-drift':
     q.wait_for_function("()=>Number(document.querySelector('#score').textContent)>=15")
     q.locator('.arcade-share textarea').first.focus();old=int(q.locator('#score').inner_text());q.keyboard.press('r');q.wait_for_timeout(100);assert int(q.locator('#score').inner_text())>=old
     q.locator('body').click(position={'x':5,'y':5});q.keyboard.press('r');q.wait_for_function("()=>Number(document.querySelector('#score').textContent)<15")
    else:
     q.wait_for_function("()=>Number(document.querySelector('#timer').textContent)<60")
     q.locator('.arcade-share textarea').first.focus();q.keyboard.press('r');q.wait_for_timeout(100);assert int(q.locator('#timer').inner_text())<60
     q.locator('canvas').focus();q.keyboard.press('r');q.wait_for_function("()=>document.querySelector('#timer').textContent==='60'")
   assert not errors,errors
   q.close()
 b.close()
server.shutdown()
