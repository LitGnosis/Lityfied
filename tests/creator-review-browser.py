"""Synthetic local browser test; no network, publication, charge or genuine creator information."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import http.server, threading, functools, json, os
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  if self.path=='/guild':self.path='/universe/guild.html'
  return super().do_GET()
 def end_headers(self):
  if self.path=='/universe/creator-review.html':
   self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(Path(__file__).resolve().parents[1]/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu'])
 for width,height in [(1440,900),(375,812)]:
  context=b.new_context(viewport={'width':width,'height':height},accept_downloads=True)
  page=context.new_page();unexpected=[];errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') and r.request.method=='GET' else (unexpected.append(r.request.url),r.abort()))
  page.goto(origin+'/guild')
  page.get_by_role('link',name='Prepare your private creator rights and review packet').click()
  assert page.url.endswith('/universe/creator-review.html')
  for name,value in {'creator':'Synthetic Creator','region':'US','title':'Example film','concept':'An original draft','requestedUse':'Screening','territory':'US','term':'1 year'}.items():page.locator('#'+name).fill(value)
  page.locator('#ai').select_option('No')
  page.locator('#likeness').select_option('No identifiable third-party person')
  page.locator('#moderation').select_option('Creator self-review completed')
  asset=page.locator('#assets fieldset').first
  asset.locator('[name=name]').fill('<img src="https://bad.example/">')
  page.locator('#adult').check();page.locator('#reviewOnly').check()
  page.locator('#add-cta').click()
  cta=page.locator('#ctas fieldset')
  cta.locator('[name=label]').fill('My shop');cta.locator('[name=url]').fill('https://public-site.com/shop?token=secret');cta.locator('[name=disclosure]').fill('Creator merchandise')
  page.locator('#build').click()
  assert 'no IP' in page.locator('#status').inner_text()
  cta.locator('[name=url]').fill('https://public-site.com/shop')
  page.locator('#build').click()
  assert page.locator('#readiness').inner_text()=='Needs clarification'
  assert page.locator('#gaps li').count()==2
  asset.locator('[name=status]').select_option('Evidence available');asset.locator('[name=evidence]').fill('Draft history retained privately')
  cta.locator('[name=creatorAttestsControl]').check()
  page.locator('#build').click()
  assert page.locator('#readiness').inner_text()=='Prepared for human review — not approved'
  assert page.locator('#output img').count()==0
  with page.expect_download() as evt:page.locator('#json').click()
  obj=json.loads(Path(evt.value.path()).read_text());assert obj['status']=='private-review-draft' and obj['ctas'][0]['reviewStatus'].startswith('NOT VERIFIED')
  with page.expect_download() as evt:page.locator('#txt').click()
  assert 'No rights cleared' in Path(evt.value.path()).read_text()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert page.evaluate('sessionStorage.length===0 && localStorage.length===0')
  other=context.new_page();other.goto(origin+'/universe/creator-review.html');assert other.locator('#creator').input_value()==''
  page.locator('#clear').click();assert page.locator('#creator').input_value()=='' and page.locator('#output').is_hidden()
  page.reload();assert page.locator('#creator').input_value()=='' and page.locator('#assets fieldset').count()==1
  assert not unexpected,unexpected
  assert not errors,errors
  print(width,height,'PASS entry, unsafe link rejection, unresolved rights, private export, clear and tab isolation')
  context.close()
 b.close()
