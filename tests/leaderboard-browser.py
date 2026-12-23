# UI-only browser fixture; production route and DB tested separately.
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json, threading, os
root=Path(__file__).resolve().parents[1]/'public'
base=Path(os.environ.get('LITY_BASE',str(Path(__file__).resolve().parents[1])))/'public'
class H(SimpleHTTPRequestHandler):
 enabled=False
 def translate_path(self,path):
  rel=path.split('?',1)[0].lstrip('/')
  return str(root/rel if (root/rel).is_file() else base/rel)
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';connect-src 'self';worker-src 'none';frame-src 'none';base-uri 'none';form-action 'none'")
  super().end_headers()
 def log_message(self,*args):pass
 def send_json(self,status,obj):
  data=json.dumps(obj).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def do_GET(self):
  if self.path=='/adult/api/leaderboard':
   self.send_json(200,{'enabled':True,'entries':[]} ) if self.enabled else self.send_json(503,{'enabled':False,'status':'leaderboard_unavailable'})
  else:super().do_GET()
 def do_POST(self):
  raw=json.loads(self.rfile.read(int(self.headers['Content-Length'])));H.requests.append(raw)
  if raw=={'action':'start'}:self.send_json(201,{'challenge':'10000000-0000-4000-8000-000000000000','seed':0})
  elif raw=={'action':'erase'}:self.send_json(200,{'status':'erased'})
  elif raw.get('action')=='submit':self.send_json(422,{'status':'invalid_replay'})
H.requests=[]
server=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_address[1]}'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/lityfied-release-20261222/chromium'),args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':390,'height':844});errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
 page.goto(origin+'/adult/leaderboard/index.html');expect(page.locator('#status')).to_contain_text('not enabled');expect(page.locator('#start')).to_be_disabled();assert not H.requests
 H.enabled=True;page.click('#refresh');expect(page.locator('#status')).to_have_text('Replay board available.');expect(page.locator('#start')).to_be_enabled();page.click('#start');expect(page.locator('#duel')).to_contain_text('Decide right now')
 page.get_by_role('button',name='Pause & verify · 3 energy').click();expect(page.locator('#duel')).to_contain_text('shield 128');expect(page.locator('#submit')).to_be_disabled();page.on('dialog',lambda d:d.accept());page.click('#erase');expect(page.locator('#status')).to_contain_text('erased');assert H.requests==[{'action':'start'},{'action':'erase'}]
 assert page.locator('body').evaluate('(e)=>e.scrollWidth<=document.documentElement.clientWidth') and not errors and all(u.startswith(origin) for u in requests)
 print('PASS mobile strict CSP: disabled fail-closed, fixture challenge opt-in, actual card result, disabled submit until win, owner erase; zero external requests. No production account or score proof.')
 browser.close()
server.shutdown()
