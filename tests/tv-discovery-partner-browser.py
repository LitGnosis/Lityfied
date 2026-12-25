"""Local real route handler + actual public partner pages. No external messages."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,json,subprocess
ROOT=Path(__file__).resolve().parents[1]
script="import {GET} from './app/api/watch/tv-feed.json/route.ts';const r=GET();console.log(JSON.stringify({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()}));"
result=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=ROOT))
assert result['status']==200
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path=='/api/watch/tv-feed.json':
   self.send_response(result['status'])
   for k,v in result['headers'].items():self.send_header(k,v)
   self.end_headers();self.wfile.write(result['body'].encode());return
  if self.path=='/distribution':self.path='/corporate/distribution.html'
  return super().do_GET()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(ROOT/'public')));Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_port}'
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  for w in [390,1440]:
   c=b.new_context(viewport={'width':w,'height':844},is_mobile=w<500,has_touch=w<500)
   for route in ['/distribution','/corporate/partner-evaluation.html']:
    page=c.new_page();req=[];errors=[]
    page.on('request',lambda r:req.append((r.method,r.url)));page.on('pageerror',lambda e:errors.append(str(e)))
    def intercept(r):
     if not r.request.url.startswith(origin+'/'):r.abort()
     else:r.continue_()
    page.route('**/*',intercept)
    page.goto(origin+route)
    expect(page.locator('a[href="/api/watch/tv-feed.json"]')).to_have_count(1)
    expect(page.locator('a[href="/feed/mrss"]')).to_have_text('NASA silent-visualization listing (MRSS)')
    assert not any(u.endswith('/api/watch/tv-feed.json') for _,u in req)
    assert all(m=='GET' and u.startswith(origin+'/') for m,u in req),req
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    link=page.locator('a[href="/api/watch/tv-feed.json"]');link.click()
    expect(page).to_have_url(origin+'/api/watch/tv-feed.json')
    d=json.loads(page.locator('body').inner_text())
    assert d['program_count']==23 and len(d['channels'])==6 and len(set(x['program_id'] for x in d['program_catalog']))==23
    assert d['platform_readiness']['roku_app_certified'] is False and d['platform_readiness']['third_party_carriage_approved'] is False
    assert len([u for _,u in req if u.endswith('/api/watch/tv-feed.json')])==1
    assert all(m=='GET' and u.startswith(origin+'/') for m,u in req),req
    assert not errors,errors
    print('PASS',w,route,'explicit read-only 23-program catalog link, no passive remote requests, post or carriage claims',flush=True)
    page.close()
   c.close()
  b.close()
finally:srv.shutdown()
