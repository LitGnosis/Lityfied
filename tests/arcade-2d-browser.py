"""Optional browser smoke: CHROMIUM=/path python tests/arcade-2d-browser.py (Playwright installed)."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import threading,os,time
root=Path(__file__).resolve().parents[1]/'public'
class H(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory=str(root),**kw)
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';connect-src 'none';worker-src 'none';frame-src 'none';base-uri 'none';form-action 'none'")
  super().end_headers()
 def log_message(self,*args):pass
http=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=http.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{http.server_address[1]}'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 for mobile in [False,True]:
  c=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
  page=c.new_page();req=[];errors=[];page.on('request',lambda r:req.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
  def press(loc):loc.tap() if mobile else loc.click()
  def key(k):page.keyboard.press(k)
  page.goto(origin+'/universe/games/tower-of-illusions/index.html');press(page.locator('#action'))
  # Test quick tap (not a prolonged press); compare sprite height with start.
  pos=lambda:page.locator('canvas').evaluate("""c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let y=0,n=0;for(let i=0;i<d.length;i+=4)if(d[i]===222&&d[i+1]===192&&d[i+2]===255){y+=Math.floor((i/4)/c.width);n++}return y/n;}""")
  start=pos();press(page.locator('[data-control=jump]')) if mobile else key('ArrowUp');page.wait_for_timeout(100);assert pos()<start-20
  # Count actual draw calls over time, not display refresh alone.
  frames=page.evaluate("""async()=>{const ctx=document.querySelector('canvas').getContext('2d');const orig=ctx.drawImage.bind(ctx);let n=0;ctx.drawImage=(...a)=>{n++;return orig(...a)};let t=performance.now();await new Promise(r=>setTimeout(r,1500));ctx.drawImage=orig;return +(n*1000/(performance.now()-t)).toFixed(1)}""")
  press(page.locator('#restart'));page.wait_for_timeout(20);assert abs(pos()-start)<3
  page.screenshot(path=f'/tmp/tower-2d-{mobile}.png')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  page.goto(origin+'/universe/games/boundary-blitz/index.html');page.select_option('#rival','2');page.select_option('#difficulty','relaxed');expect(page.locator('#opponent')).to_have_text('The Conversation Hijacker');press(page.locator('#start'));assert page.locator('#window').get_attribute('max')=='9';expect(page.locator('#round')).to_contain_text('Round 1')
  assert page.locator('#tactic').evaluate('(e)=>e.getBoundingClientRect().top>=0 && e.getBoundingClientRect().bottom<innerHeight')
  if mobile:assert page.locator('#cards').evaluate('(e)=>e.getBoundingClientRect().top<innerHeight')
  match={'Guilt gambit':('clarify','1'),'False urgency':('verify','2'),'Scope expansion':('limit','3'),'Dismissive interruption':('redirect','4')}
  counts=0
  while page.locator('body').get_attribute('data-phase')=='playing':
   deadline=time.monotonic()+9
   while page.locator('body').get_attribute('data-phase')=='playing' and 'Incoming tactic' not in page.locator('#round').text_content():
    assert time.monotonic()<deadline;page.wait_for_timeout(100)
   if page.locator('body').get_attribute('data-phase')!='playing':break
   card,k=match[page.locator('#tactic').inner_text()]
   if mobile:press(page.locator('[data-card='+card+']'))
   else:key(k)
   counts+=1;assert counts<=10
  expect(page.locator('body')).to_have_attribute('data-phase','won');expect(page.locator('#shield')).to_have_text('0 / 150')
  page.screenshot(path=f'/tmp/boundary-2d-{mobile}.png',full_page=True)
  press(page.locator('#rematch'));expect(page.locator('#opponent')).to_have_text('The Conversation Hijacker');expect(page.locator('#shield')).to_have_text('150 / 150')
  press(page.locator('#restart'));expect(page.locator('#opponent')).to_have_text('The Deadline Broker');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  req.clear();page.goto(origin+'/family/lantern-valley-light-weaver/index.html')
  assert page.locator('#level option').count()==25
  for i in range(25):
   page.select_option('#level',str(i))
   turns=0
   while not page.locator('#hint').is_disabled():
    press(page.locator('#hint'));hint=page.locator('.tile.hinted');assert hint.count()==1
    if mobile:press(hint)
    else:hint.focus();key('Enter')
    turns+=1;assert turns<6
    if turns==1:
     press(page.locator('#undo'));expect(page.locator('#moves')).to_have_text('0 gentle turns');press(page.locator('#hint'));press(page.locator('.tile.hinted'))
   assert page.locator('#goal').inner_text().split('/')[0].strip()==page.locator('#goal').inner_text().split('/')[1].strip().split(' ')[0]
  assert page.locator('#message').inner_text().startswith('Wonderful')
  page.screenshot(path=f'/tmp/family-2d-{mobile}.png')
  assert page.evaluate('Object.keys(localStorage).length===0 && Object.keys(sessionStorage).length===0 && document.cookie===""')
  assert set(req)=={origin+'/family/lantern-valley-light-weaver/'+x for x in ['index.html','game.js','game.css']},req
  assert not errors,errors
  print(f'PASS {"mobile touch" if mobile else "desktop keyboard"}: tower quick jump/reset {frames} canvas draws/s; boundary relaxed victory {counts} rounds same rival/next rival restart; family all 25 hint/undo/real moves, no network other than 3 first-party files, no storage',flush=True)
  c.close()
 browser.close()
http.shutdown()
