"""Built isolated Next test; GET only. Mock UI capability never submits or uploads."""
import os, urllib.request
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
base=os.environ.get('LITYFIED_SECURITY_LOCAL','http://127.0.0.1:34860').rstrip('/')
assert urlsplit(base).hostname in ('127.0.0.1','localhost'), 'Use isolated Next only'
routes=[(slug,path) for slug in ('licensing','wholesale','events') for path in ('/'+slug,'/universe/'+slug+'.html')]
policy="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
with urllib.request.urlopen(base+'/api/inquiries',timeout=10) as reply:
 assert reply.read().decode()=='{"enabled":false}' and reply.headers['Cache-Control']=='no-store'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for width in (390,1440):
  page=browser.new_page(viewport={'width':width,'height':844 if width==390 else 900},has_touch=width==390,is_mobile=width==390)
  errors=[];outside=[];requests=[];bad_method=[];mock=[False]
  page.add_init_script("window.__cspProblems=[];document.addEventListener('securitypolicyviolation',e=>window.__cspProblems.push(e.violatedDirective+': '+e.blockedURI))")
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('console',lambda e:errors.append(e.text) if e.type=='error' and ('Content Security Policy' in e.text or 'violates the following' in e.text) else None)
  def gate(r):
   x=r.request;requests.append((x.method,x.url))
   if x.method!='GET':
    bad_method.append((x.method,x.url));r.abort();return
   if not x.url.startswith(base+'/'):outside.append(x.url);r.abort();return
   if mock[0] and x.url==base+'/api/inquiries':
    r.fulfill(status=200,content_type='application/json',body='{"enabled":true,"acknowledgmentAvailable":true}');return
   r.continue_()
  page.route('**/*',gate)
  for slug,path in routes:
   before=len(requests)
   with page.expect_response(lambda r:r.url==base+'/api/inquiries') as capability:
    response=page.goto(base+path,wait_until='networkidle')
   assert response and response.status==200 and capability.value.json()=={'enabled':False},path
   assert response.headers.get('content-security-policy')==policy,path
   assert response.headers.get('referrer-policy')=='no-referrer',path
   assert response.headers.get('permissions-policy')=='camera=(), microphone=(), geolocation=(), payment=()',path
   expect(page.locator('main h1')).to_be_visible()
   expect(page.locator('[data-inquiry-kind="'+slug+'"]')).to_be_hidden()
   expect(page.locator('form')).to_have_count(0)
   assert page.locator('a[href^="mailto:"]').count()>=6,path
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),path
   if slug=='licensing':
    copy=page.locator('[data-copy-contact]');expect(copy).to_be_visible()
    copy.click();expect(page.locator('[data-partnership-contact] [role=status]')).to_contain_text('No email was sent.')
   if slug=='wholesale':
    page.locator('#wholesale-webmail summary').first.click();expect(page.locator('#wholesale-webmail')).to_have_attribute('open','')
   assert not page.evaluate('window.__cspProblems'),(path,page.evaluate('window.__cspProblems'))
   assert not errors and not outside and not bad_method,(path,errors,outside,bad_method)
   assert any(x[1]==base+'/api/inquiries' for x in requests[before:]),path
  # Guild is separate: real local draft and first-party explicit kit fetch.
  for path in ('/guild','/universe/guild.html'):
   before=len(requests)
   response=page.goto(base+path,wait_until='networkidle')
   assert response and response.status==200 and response.headers.get('content-security-policy')==policy,path
   expect(page.locator('#affiliate-draft-builder')).to_be_visible()
   expect(page.locator('#offer-status')).to_contain_text('Affiliate enrollment is not open')
   expect(page.locator('form')).to_have_count(0)
   page.locator('#creator-handle').fill('@SyntheticQA')
   page.locator('#creator-region').fill('US')
   page.locator('#affiliate-draft').click()
   expect(page.locator('#affiliate-output')).to_be_visible()
   assert '@SyntheticQA' in page.locator('#affiliate-message').input_value()
   assert page.locator('#affiliate-mail').get_attribute('href').startswith('mailto:litgnosisllc@gmail.com?')
   page.locator('#affiliate-reset').click()
   expect(page.locator('#affiliate-output')).to_be_hidden()
   page.locator('#kit-language').select_option('es')
   with page.expect_response(lambda r:r.url==base+'/kits/creator/es.txt') as kit:
    page.locator('#kit-preview').click()
   assert kit.value.status==200
   expect(page.locator('#kit-text')).to_be_visible()
   expect(page.locator('#kit-status')).to_contain_text('kit ready.')
   assert not any('/api/inquiries' in x[1] for x in requests[before:]),path
   assert not page.evaluate('window.__cspProblems'),path
   assert not errors and not outside and not bad_method,(path,errors,outside,bad_method)
  # Fixture only: prove least-privilege CSP preserves existing opt-in UI if
  # authorized later. No production TEST flags, no submitting even locally.
  mock[0]=True
  for slug,path in routes:
   response=page.goto(base+path,wait_until='networkidle')
   expect(page.locator('[data-inquiry-kind="'+slug+'"] form')).to_be_visible()
   expect(page.locator('input[name=adultRepresentative]')).not_to_be_checked()
   expect(page.locator('input[name=consent]')).not_to_be_checked()
   assert not page.evaluate('window.__cspProblems'),path
  mock[0]=False
  for path in ('/watch/kids','/lil-lit','/universe/glowville-lanterns.html'):
   before=len(requests);response=page.goto(base+path,wait_until='networkidle')
   assert response and response.status==200,path
   assert "connect-src 'none'" in response.headers.get('content-security-policy',''),path
   assert not any('/api/inquiries' in x[1] or 'challenges.cloudflare.com' in x[1] for x in requests[before:]),path
  assert not bad_method and not errors and not outside,(bad_method,errors,outside)
  print('PASS',width,'six canonical/alias pages with exact CSP, real disabled capability, manual drafts/copy, hypothetical opt-in UI without POST, Guild local draft/reset and first-party kit, no family inquiry or external egress',flush=True)
  page.close()
 browser.close()
