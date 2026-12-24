from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os,json
root=Path(__file__).resolve().parents[1]/'public'
# Real production guide scripts and strict production CSP. Only the server-clock
# timestamp is fixed to put an actual scheduled transition within test time.
EPOCH=1798070400000
START=EPOCH+224833-9000
class H(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';img-src 'self';media-src 'self' https://litgnosis.com https://assets.science.nasa.gov;connect-src 'self';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'")
  super().end_headers()
 def do_GET(self):
  if self.path=='/feed/utc-clock':
   body=json.dumps({'epochMs':START}).encode()
   self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body);return
  if self.path in ('/watch/live','/watch/tv'):
   self.path='/universe/live-guide.html' if self.path=='/watch/live' else '/universe/tv-mode.html'
  return super().do_GET()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=root));Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
  for mobile in [False,True]:
   context=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile,permissions=['notifications'])
   page=context.new_page();errors=[];requests=[];csp=[]
   page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
   page.add_init_script('Date.now=()=>'+str(START+600000))
   page.add_init_script("document.addEventListener('securitypolicyviolation',e=>window.testCSP=(window.testCSP||[]).concat(e.violatedDirective))")
   page.goto(origin+('/watch/live' if mobile else '/watch/tv'))
   expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized');expect(page.locator('#screen-title')).to_contain_text('The Programming');expect(page.locator('.future-lanes')).to_contain_text('not currently broadcasting');assert page.locator('.future-lanes button').count()==0
   assert page.locator('#progress-prime').evaluate('(e)=>e.value>90 && e.value<100 && e.max===100')
   assert page.locator('#channel-video').evaluate('(e)=>!e.getAttribute("src")&&e.paused')
   r=page.locator('#up-next li').first.get_by_role('button',name='Remind me: The Borrowed Door',exact=False)
   expect(r).to_be_visible();r.click();expect(r).to_have_attribute('aria-pressed','true')
   expect(page.locator('#saved-reminders')).to_contain_text('The Borrowed Door')
   if page.locator('#enable-browser-notices').is_visible():page.locator('#enable-browser-notices').click();expect(page.locator('#reminder-status')).to_contain_text('permission granted')
   openbtn=page.locator('#open-surfer');openbtn.click()
   dlg=page.locator('#channel-surfer');expect(dlg).to_be_visible()
   assert dlg.evaluate('(e)=>e.open && e.scrollWidth<=e.clientWidth+1')
   assert dlg.locator('article').count()==3
   assert dlg.locator('progress').first.evaluate('(e)=>e.value>90')
   if os.environ.get('RETENTION_SCREENSHOTS'):page.screenshot(path='/tmp/lityfied-retention-release/'+('mobile' if mobile else 'desktop')+'.png')
   selected=dlg.get_by_role('button',name='Watch now: Lityfied Prime');expect(selected).to_be_focused()
   if not mobile:
    page.keyboard.press('ArrowRight');assert dlg.evaluate('e=>e.contains(document.activeElement)')
    page.keyboard.press('ArrowDown');assert dlg.evaluate('e=>e.contains(document.activeElement)')
   f=dlg.get_by_role('button',name='Follow Lityfied Prime');f.click();expect(f).to_have_attribute('aria-pressed','true')
   f2=dlg.get_by_role('button',name='Follow Lit Gnosis Mindset');f2.click();expect(f2).to_have_attribute('aria-pressed','true')
   f3=dlg.get_by_role('button',name='Follow Lityfied Space Visuals');f3.click();expect(f3).to_have_attribute('aria-pressed','true')
   if mobile:dlg.locator('#close-surfer').tap()
   else:page.keyboard.press('Escape')
   expect(dlg).not_to_be_visible();expect(openbtn).to_be_focused()
   expect(page.locator('#follow-digest li')).to_have_count(3)
   expect(page.locator('#reminder-status')).to_contain_text('Starting on the schedule: The Borrowed Door',timeout=14000)
   expect(page.locator('#saved-reminders li')).to_have_count(0)
   expect(page.locator('#screen-title')).to_have_text('The Borrowed Door')
   assert page.locator('#progress-prime').evaluate('(e)=>e.value>=0 && e.value<90')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   data=page.evaluate("JSON.parse(localStorage.getItem('lityfied-channel-retention-v1'))")
   assert sorted(data['follows'])==['mindset','prime','space'] and not data['reminders']
   # Browser reload retains only explicit local preferences.
   page.reload();expect(page.locator('#follow-digest li')).to_have_count(3)
   page.locator('#follow-prime').click();expect(page.locator('#follow-digest li')).to_have_count(2)
   page.locator('#clear-retention').click();expect(page.locator('#follow-digest li')).to_have_count(0)
   assert page.evaluate("localStorage.getItem('lityfied-channel-retention-v1')===null")
   # Tune the actual video channel by explicit user gesture in the modal.
   page.locator('#open-surfer').click();dlg.get_by_role('button',name='Watch now: Lityfied Prime').click()
   expect(dlg).not_to_be_visible();expect(page.locator('#join-channel')).to_have_text('Leave channel',timeout=10000)
   assert page.locator('#channel-video').evaluate('(v)=>!!v.getAttribute("src")')
   page.locator('#join-channel').click();assert page.locator('#channel-video').evaluate('(v)=>!v.getAttribute("src")&&v.paused')
   assert not errors,errors;assert not page.evaluate('window.testCSP||[]'),page.evaluate('window.testCSP||[]')
   assert all(url.startswith(origin) for url in requests),[url for url in requests if not url.startswith(origin)]
   print('PASS', 'mobile' if mobile else 'TV desktop keyboard','real three-channel progress, modal focus/Escape, follow/persist/clear, optional notification permission, actual scheduled reminder transition, tune/stop, strict production CSP; only local fixture requests')
   context.close()
  b.close()
finally:server.shutdown()
