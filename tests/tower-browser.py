from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import threading,os
root=Path(__file__).resolve().parents[1]/'public'
class H(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory=str(root),**kw)
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';connect-src 'none';worker-src 'none';frame-src 'none';base-uri 'none';form-action 'none'")
  super().end_headers()
 def log_message(self,*args): pass
http=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=http.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{http.server_address[1]}'
def position(page):
 return page.locator('canvas').evaluate('''c=>{const x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let a=0,b=0,n=0;for(let i=0;i<x.length;i+=4){if(x[i]===222&&x[i+1]===192&&x[i+2]===255){a+=(i/4)%c.width;b+=Math.floor(i/4/c.width);n++}}return [a/n,b/n]}''')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/lityfied-release-20261222/chromium'),args=['--no-sandbox'])
 for mobile in [False,True]:
  context=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
  page=context.new_page();err=[];req=[];page.on('pageerror',lambda e:err.append(str(e)));page.on('request',lambda r:req.append(r.url))
  page.goto(origin+'/universe/games/tower-of-illusions/index.html');page.click('#action');expect(page.locator('#message')).to_be_hidden();page.wait_for_timeout(100);pos=position(page);assert pos[0]>0
  if mobile:
   cdp=context.new_cdp_session(page)
   def touch(id,ms):
    r=page.get_by_role('button',name=id,exact=True).bounding_box();cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':r['x']+r['width']/2,'y':r['y']+r['height']/2}]});page.wait_for_timeout(ms);cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
   touch('Move right',130);page.wait_for_timeout(70);assert position(page)[0]>pos[0]+15
   touch('Illumination Pulse',100);expect(page.locator('#pulseState')).to_contain_text('PULSE ')
   old=position(page);touch('Jump',120);assert position(page)[1]<old[1]-25
  else:
   page.keyboard.down('ArrowRight');page.wait_for_timeout(130);page.keyboard.up('ArrowRight');assert position(page)[0]>pos[0]+15
   page.keyboard.down('e');page.wait_for_timeout(100);page.keyboard.up('e');expect(page.locator('#pulseState')).to_contain_text('PULSE ')
   old=position(page);page.keyboard.down('ArrowUp');page.wait_for_timeout(120);page.keyboard.up('ArrowUp');assert position(page)[1]<old[1]-25
  page.click('#pause');expect(page.locator('#messageTitle')).to_have_text('Paused');frozen=position(page);page.wait_for_timeout(200);assert position(page)==frozen
  page.click('#action');expect(page.locator('#message')).to_be_hidden();page.click('#restart');page.wait_for_timeout(100);assert abs(position(page)[0]-pos[0])<5
  page.click('#mute');expect(page.locator('#mute')).to_have_text('Sound on');page.click('#mute');expect(page.locator('#mute')).to_have_text('Sound off')
  assert page.locator('body').evaluate('(e)=>e.scrollWidth<=document.documentElement.clientWidth') and not err and all(u.startswith(origin) for u in req)
  print('PASS', 'mobile real touch' if mobile else 'desktop keyboard','move, pulse, jump, pause, restart, sound toggle, strict CSP');context.close()
 browser.close()
http.shutdown()
