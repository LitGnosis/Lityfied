"""Actual frontend browser smoke using the apex route handler plus /watch rewrite.
No external media is loaded; source choice is verified separately by player tests."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,threading,subprocess,json,re
repo=Path(__file__).resolve().parents[1];root=repo/'public'
script="import {GET} from './app/route.ts';const r=await GET(new Request('https://lityfied.com/')); console.log(JSON.stringify({headers:Object.fromEntries(r.headers),body:await r.text()}));"
apex=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=repo))
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(root),**kw)
 def do_GET(self):
  path=self.path.split('?')[0]
  if path=='/':
   self.send_response(200)
   for k,v in apex['headers'].items():self.send_header(k,v)
   self.end_headers();self.wfile.write(apex['body'].encode());return
  if path=='/api/watch/live/guide':
   body=subprocess.check_output(['node','--input-type=module','-e',"import {buildGuide} from './lib/lityfied-watch-guide.mjs'; console.log(JSON.stringify(buildGuide()))"],cwd=repo)
   self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(body);return
  self.path={'/watch':'/universe/tv.html','/watch/kids':'/universe/glowville-lanterns.html'}.get(path,self.path)
  super().do_GET()
 def end_headers(self):
  if self.path!='/':self.send_header('Content-Security-Policy',apex['headers']['content-security-policy'])
  super().end_headers()
 def log_message(self,*args):pass
http=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=http.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{http.server_address[1]}'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for route in ['/','/watch','/universe/tv.html','/watch/kids']:
  for width in [390,1440]:
   c=b.new_context(viewport={'width':width,'height':844},is_mobile=width<500,has_touch=width<500,timezone_id='Pacific/Auckland',reduced_motion='reduce')
   page=c.new_page();errors=[];outside=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:outside.append(r.url) if not r.url.startswith(origin) else None)
   page.clock.install(time=__import__('datetime').datetime.fromisoformat('2026-12-25T05:58:00+00:00'))
   page.goto(origin+route,wait_until='domcontentloaded')
   if route!='/watch/kids':expect(page.locator('body')).to_have_class(re.compile('watch-app-ready'))
   expect(page.locator('.watch-christmas-greeting')).to_have_count(0)
   page.clock.fast_forward(121000)
   if route=='/watch/kids':
    expect(page.locator('.watch-christmas-greeting')).to_have_count(0)
   else:
    greeting=page.get_by_role('complementary',name='Christmas greeting');expect(greeting).to_be_visible();expect(greeting).to_contain_text('Merry Christmas from Lityfied Studio.')
    assert page.locator('.watch-christmas-greeting').count()==1
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    assert page.locator('.watch-christmas-greeting').bounding_box()['height']<100
    if os.getenv('CHRISTMAS_SHOTS'):page.screenshot(path=f"{os.getenv('CHRISTMAS_SHOTS')}/greeting-{route.replace('/','_')}-{width}.png")
    expect(page.locator('.wah-thumb').first).to_be_visible()
   page.clock.set_system_time(__import__('datetime').datetime.fromisoformat('2026-12-26T05:59:59+00:00'))
   page.reload(wait_until='domcontentloaded')
   if route!='/watch/kids':
    expect(page.locator('.watch-christmas-greeting')).to_be_visible()
   page.clock.fast_forward(2000)
   expect(page.locator('.watch-christmas-greeting')).to_have_count(0)
   assert not errors,errors;assert not outside,outside
   print('PASS',route,width,'Chicago activation/expiry, cross-timezone date, family isolation, no passive egress',flush=True)
   c.close()
 b.close()
http.shutdown()
