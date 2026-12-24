"""Real separate Chromium processes, no STUN/TURN or signaling server."""
import http.server, pathlib, socketserver, threading, os
from playwright.sync_api import sync_playwright
REPO=pathlib.Path(__file__).resolve().parent.parent
ROOT=REPO/'public'
STAGE=REPO/'staged-ai/arcade-direct'
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
 def translate_path(self,path):
  name=path.rsplit('/',1)[-1]
  if path.startswith('/universe/games/sovereign-aura/online/') and name in {'direct.html','direct.css','direct.mjs','direct-transport.mjs'}:return str(STAGE/name)
  return super().translate_path(path)
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
with socketserver.ThreadingTCPServer(('127.0.0.1',0), Handler) as server:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 root=f'http://127.0.0.1:{server.server_address[1]}'
 url=root+'/universe/games/sovereign-aura/online/direct.html'
 with sync_playwright() as p:
  args=['--no-sandbox','--enable-unsafe-swiftshader']
  executable=os.environ.get('CHROMIUM_EXECUTABLE','/tmp/chromium')
  a_browser=p.chromium.launch(executable_path=executable,headless=True,args=args)
  b_browser=p.chromium.launch(executable_path=executable,headless=True,args=args)
  a=a_browser.new_page(viewport={'width':1200,'height':900})
  b=b_browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
  errors=[];remote=[]
  for page in (a,b):
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('request',lambda req:remote.append(req.url) if not req.url.startswith(root) else None)
   page.goto(url);assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  a.locator('#host').click();assert 'Confirm adult use' in a.locator('#status').inner_text()
  a.locator('#consent').check();b.locator('#consent').check()
  a.locator('#host').click();b.locator('#guest').click()
  a.wait_for_function("() => document.querySelector('#outgoing').value.length>10",timeout=15000)
  b.locator('#incoming').fill(a.locator('#outgoing').input_value());b.locator('#apply').click()
  b.wait_for_function("() => document.querySelector('#outgoing').value.length>10",timeout=15000)
  a.locator('#incoming').fill(b.locator('#outgoing').input_value());a.locator('#apply').click()
  a.locator('#match').wait_for(state='visible',timeout=30000);b.locator('#match').wait_for(state='visible',timeout=30000)
  a.wait_for_timeout(300);assert a.locator('#outgoing').input_value()=='' and b.locator('#incoming').input_value()==''
  def ship_x(page, rgb):
   return page.locator('#arena').evaluate('''(c,rgb)=>{const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let count=0,sum=0;for(let i=0;i<data.length;i+=4){if(data[i]===rgb[0]&&data[i+1]===rgb[1]&&data[i+2]===rgb[2]){count++;sum+=((i/4)%c.width);}}return count?sum/count:0}''',rgb)
  gold=[246,215,128];violet=[185,160,250]
  x=ship_x(b,gold);assert x>0
  a.keyboard.down('ArrowRight');a.wait_for_timeout(1000);a.keyboard.up('ArrowRight');b.wait_for_timeout(200)
  assert ship_x(b,gold)>x+40,(x,ship_x(b,gold))
  x=ship_x(a,violet);assert x>0
  btn=b.locator('[data-dir=left]');box=btn.bounding_box();touch=b.context.new_cdp_session(b);touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}]})
  b.wait_for_timeout(1000);touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});a.wait_for_timeout(200)
  assert ship_x(a,violet)<x-40,(x,ship_x(a,violet))
  b.locator('#dash').click();a.wait_for_timeout(300);assert b.locator('#dash').is_disabled()
  b.locator('#leave').click()
  a.wait_for_function("() => document.querySelector('#match-status').textContent.includes('Opponent')",timeout=10000)
  assert a.locator('#match').get_by_role('link',name='Ordinary invitation rooms').get_attribute('href')=='index.html'
  assert not errors,errors
  assert not remote,remote
  print('PASS actual two independent Chromium processes, manual host/guest ICE data-only connection, remote keyboard/touch motion and dodge, private code cleared, disconnect and ordinary/solo fallback, no external HTTP requests')
  a_browser.close();b_browser.close()
 server.shutdown()
