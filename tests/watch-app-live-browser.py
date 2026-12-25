"""Actual Chromium against the module, real guide generator, exact same-origin fixture.
No external media, accounts or tracking. Root /watch is mounted by fixture."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import functools, http.server, threading, subprocess, json, os
root=Path(__file__).resolve().parents[1]/'public'
repo=root.parent
guide=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {buildGuide} from './lib/lityfied-watch-guide.mjs'; console.log(JSON.stringify(buildGuide(Date.UTC(2026,11,24)+637739)))"],cwd=repo))
HTML='''<!doctype html><html><head><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/universe/watch-app/live.css"><script type="module" src="/universe/watch-app/live.mjs"></script></head><body><main><section id="watch-app-live" aria-label="Now on the scheduled channels"></section><div style="height:1800px">Scroll space</div></main></body></html>'''
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path in ['/watch','/family/test']:
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(HTML.encode());return
  if self.path=='/api/watch/live/guide':
   body=json.dumps(guide).encode()
   self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body);return
  if self.path.startswith('/watch/live?channel='):
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html><title>Guide route fixture</title>');return
  return super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu'])
 for width,height in [(1440,900),(375,812)]:
  c=b.new_context(viewport={'width':width,'height':height});p=c.new_page();unexpected=[];requests=[];errors=[]
  def route(r):
   if not r.request.url.startswith(origin+'/'):unexpected.append(r.request.url);r.abort()
   else:r.continue_()
  p.route('**/*',route);p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:requests.append(r.url))
  p.goto(origin+'/watch')
  p.locator('.watch-live-card').last.wait_for();assert p.locator('.watch-live-card').count()==6
  assert p.locator('.watch-live-channel').all_inner_texts()==['Lityfied Space Visuals','Mind & Body Interviews','Science & Intelligence','Culture & Innovation','Cosmos & Physical World','Life & Materials']
  assert p.locator('.watch-live-badge').all_inner_texts()==['UTC SCHEDULED']*6
  assert p.locator('.watch-live-next').first.inner_text().startswith('Next:')
  assert all(s.startswith('/universe/') for s in p.locator('.watch-live-art img').evaluate_all('(imgs)=>imgs.map(i=>i.getAttribute("src"))'))
  before=p.locator('.watch-live-progress').first.evaluate('(e)=>e.value')
  p.wait_for_timeout(1100);after=p.locator('.watch-live-progress').first.evaluate('(e)=>e.value')
  # Fixture begins 1.833 seconds before Space's first full-length program ends.
  assert after>before or p.locator('.watch-live-program').first.inner_text()=='Cosmic Cycles: The Moon'
  p.wait_for_timeout(1400);assert p.locator('.watch-live-program').first.inner_text()=='Cosmic Cycles: The Moon'
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  cardwidth=p.locator('.watch-live-card').first.bounding_box()['width'];assert abs(cardwidth-(300 if width>600 else width*.68))<2
  assert p.locator('.watch-live-card-link').evaluate_all('(a)=>a.map(x=>x.getAttribute("href"))')==['/watch/live?channel=space','/watch/live?channel=interviews','/watch/live?channel=intelligence','/watch/live?channel=culture','/watch/live?channel=cosmos','/watch/live?channel=life']
  p.evaluate('window.scrollTo(0,1500)');p.wait_for_timeout(300);p.evaluate('window.scrollTo(0,0)');p.wait_for_timeout(400)
  # Rapid viewport changes do not evade the minimum refresh interval.
  assert requests.count(origin+'/api/watch/live/guide')==1
  p.get_by_role('link',name='Full TV guide →').wait_for()
  p.locator('.watch-live-card-link').first.click();assert p.url==origin+'/watch/live?channel=space'
  assert not unexpected,unexpected;assert not errors,errors
  # Fail closed on malicious/mismatched schedule. No forged external poster/media.
  x=c.new_page();bad=json.loads(json.dumps(guide));bad['channels'][0]['now_playing']['title']='<img src=x onerror=alert(1)>';bad['channels'][0]['now_playing']['poster_url']='https://bad.example/x.jpg'
  x.route('**/api/watch/live/guide',lambda r:r.fulfill(status=200,content_type='application/json',body=json.dumps(bad)))
  x.goto(origin+'/watch');x.get_by_text('Current schedule is unavailable.').wait_for();assert x.locator('.watch-live-card').count()==0;assert x.get_by_role('link',name='Open the scheduled TV guide').get_attribute('href')=='/watch/live'
  assert x.locator('.watch-live-fallback-card').count()==6
  assert x.locator('.watch-live-fallback-card').evaluate_all('(a)=>a.map(x=>x.getAttribute("href"))')==['/watch/live?channel=space','/watch/live?channel=interviews','/watch/live?channel=intelligence','/watch/live?channel=culture','/watch/live?channel=cosmos','/watch/live?channel=life']
  assert x.locator('.watch-live-fallback-card .watch-live-badge,.watch-live-fallback-card progress').count()==0
  assert not x.locator('.watch-live-fallback-card img').evaluate_all('(imgs)=>imgs.some(i=>!i.getAttribute("src").startsWith("/universe/"))')
  if width==1440:
   # The first real request is deliberately aborted, then the same authorized
   # read-only endpoint recovers without a user reload or invented schedule.
   z=c.new_page();tries=[]
   def transient(r):
    tries.append(r.request.url)
    if len(tries)==1:r.abort()
    else:r.fulfill(status=200,content_type='application/json',body=json.dumps(guide))
   z.route('**/api/watch/live/guide',transient);z.goto(origin+'/watch');z.get_by_text('Current schedule is unavailable.').wait_for()
   assert z.locator('.watch-live-fallback-card').first.is_visible() and z.locator('.watch-live-card').count()==0
   z.locator('.watch-live-card').last.wait_for(timeout=16000);assert z.locator('.watch-live-card').count()==6 and len(tries)==2
   assert not z.locator('.watch-live-fallback').is_visible();z.close()
  # Even if markup/module is maliciously injected on a child route, no mount/request.
  y=c.new_page();child_requests=[];y.on('request',lambda r:child_requests.append(r.url));y.goto(origin+'/family/test');y.wait_for_timeout(300)
  assert not any('/api/watch/live/guide' in r for r in child_requests);assert y.locator('.watch-live-head').count()==0
  print(width,height,'PASS exact schedule, rollover, bounded retry, local links, fallback and family exclusion');c.close()
 b.close()
