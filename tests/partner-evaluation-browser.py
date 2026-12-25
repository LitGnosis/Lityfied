from playwright.sync_api import sync_playwright
import functools, http.server, os, threading
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit
root=Path(__file__).resolve().parents[1]/'public'
routes={'/invest':'/universe/invest.html','/deals':'/universe/deals.html','/distribution':'/corporate/distribution.html','/partners':'/universe/partners.html','/gaming':'/corporate/gaming.html','/watch':'/universe/tv.html','/rights':'/universe/rights.html','/creator-lab/editor':'/creator-lab/editor/index.html'}
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  url=urlsplit(self.path)
  if url.path in routes: self.path=urlunsplit(('','',routes[url.path],url.query,''))
  return super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu'])
  for mobile in (False,True):
   page=b.new_page(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
   errors=[];pages=[];post_requests=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('request',lambda r:post_requests.append(r.url) if r.method != 'GET' and r.method != 'HEAD' else None)
   # Users enter through the existing enterprise navigation, then open the evaluation.
   page.goto(origin+'/deals'); page.wait_for_load_state('domcontentloaded')
   assert page.get_by_role('link',name='Open live studio evaluation brief').count()==1
   page.get_by_role('link',name='Corporate development',exact=True).first.click()
   page.wait_for_load_state()
   assert page.url.endswith('/invest')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   assert page.locator('.proof-stat').count()==3
   assert page.locator('.evaluation-hero img').evaluate('(i)=>i.complete&&i.naturalWidth>0')
   page.screenshot(path='/tmp/investor-hero-'+('mobile' if mobile else 'desktop')+'.png')
   page.get_by_role('link',name='Open buyer & investor review brief').click();page.wait_for_load_state()
   assert page.url.endswith('/corporate/partner-evaluation.html')
   assert page.locator('.evidence-row').count()==5
   assert page.locator('#diligence li').count()==6
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   assert page.locator('[data-print-evaluation]').is_visible()
   page.evaluate('window.print=()=>window._printed=true')
   page.locator('[data-print-evaluation]').click()
   assert page.evaluate('window._printed===true')
   page.screenshot(path='/tmp/investor-eval-'+('mobile' if mobile else 'desktop')+'.png')
   # Download only a browser print test (not publishing or sending it).
   if not mobile: page.pdf(path='/tmp/lityfied-evaluation-print-test.pdf',format='Letter',print_background=False)
   page.locator('#evidence a[href="/watch"]').click();page.wait_for_load_state()
   assert page.url.endswith('/watch')
   assert page.locator('#screening-cards article').count()>=13
   page.go_back();page.wait_for_load_state()
   page.get_by_role('link',name='Prepare inquiry',exact=True).click()
   assert page.url.endswith('/partners#partner-inquiry')
   page.locator('#partner-form').wait_for(state='visible')
   page.locator('#partner-org').fill('Synthetic evaluation QA only')
   page.locator('#partner-lane').select_option(label='Strategic partnership or investment discussion')
   page.locator('#partner-region').fill('Test only')
   page.locator('#partner-summary').fill('Synthetic local test: evaluate a scoped pilot with no contact or submission.')
   page.locator('#partner-adult').check()
   page.locator('#partner-form button[type=submit]').click()
   page.locator('#partner-result').wait_for(state='visible')
   draft=page.locator('#partner-draft').input_value()
   assert 'Synthetic evaluation QA only' in draft and 'scoped pilot' in draft
   assert page.locator('#partner-mail').get_attribute('href').startswith('mailto:contact@lityfied.com')
   assert not post_requests,post_requests
   assert not errors,errors
   print('PASS',('mobile' if mobile else 'desktop'),'enterprise → corporate → evaluation → Watch → reviewed email draft only; no POST')
   page.close()
  b.close()
finally:server.shutdown()
