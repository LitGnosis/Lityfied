"""Read-only browser and HTTP smoke against an isolated local built Next server."""
import os,urllib.request,urllib.error
from playwright.sync_api import sync_playwright
base=os.environ.get('LITYFIED_SECURITY_LOCAL','http://127.0.0.1:38217')
assert base.startswith('http://127.0.0.1:') or base.startswith('http://localhost:')
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect)
def get(path):
 try:return opener.open(base+path,timeout=10)
 except urllib.error.HTTPError as error:return error
for path in ['/lil-lit','/universe/lil-lit.html','/universe/glowville-lanterns.html','/universe/glowville-game.html']:
 with get(path) as r:
  assert r.status==200,(path,r.status)
  csp=r.headers.get('content-security-policy','')
  assert "connect-src 'none'" in csp and "frame-ancestors 'none'" in csp
  assert 'payment=()' in r.headers.get('permissions-policy','')
  assert r.headers.get('cache-control')=='no-store'
  assert r.headers.get('x-frame-options')=='DENY'
  print('PASS HTTP',path,csp)
with get('/.well-known/security.txt') as r:
 assert r.status==200,(r.status,r.read()[:120])
 assert r.headers.get('content-type','').startswith('text/plain')
 assert r.read().decode().startswith('Contact: mailto:hello@litgnosis.com')
 print('PASS RFC security.txt')
for path,target in [('/security.txt','/.well-known/security.txt'),('/privacy','/policies#privacy'),('/terms','/policies#terms')]:
 with get(path) as r:assert r.status==308 and r.headers.get('location')==target,(path,r.status,r.headers.get('location'))
with get('/glowville-game.html') as r:assert r.status==307 and r.headers.get('location')=='https://litgnosis.com/glowville-game.html'
for path in ['/api/inquiries','/api/fulfillment','/api/checkout']:
 with get(path) as r:assert r.headers.get('cache-control')=='no-store',(path,r.status,r.headers.get('cache-control'))
with get('/embed/ritual') as r:
 assert r.status==200 and 'frame-ancestors *' in r.headers.get('content-security-policy','')
 assert not r.headers.get('x-frame-options')
with get('/') as r:assert r.headers.get('strict-transport-security')=='max-age=86400' and not r.headers.get('x-powered-by')
print('PASS policies redirects, no-cache APIs, legitimate standalone embed, host-only HSTS')
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 for mobile in (False,True):
  c=browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1440,'height':900},has_touch=mobile,is_mobile=mobile,accept_downloads=True)
  p=c.new_page();issues=[];outbound=[]
  p.on('pageerror',lambda e:issues.append(str(e)));p.on('console',lambda e:issues.append(e.text) if e.type=='error' and ('violates' in e.text or 'Content Security Policy' in e.text) else None)
  p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else (outbound.append(r.request.url),r.abort()))
  def press(l): (l.tap if mobile else l.click)()
  p.goto(base+'/lil-lit')
  press(p.get_by_role('link',name='Explore free Glowville stories and games'))
  p.wait_for_url('**/universe/glowville-lanterns.html')
  p.locator('#next').wait_for(state='visible')
  before=p.locator('#chapter').inner_text();press(p.locator('#next'));assert p.locator('#chapter').inner_text()!=before
  p.goto(base+'/universe/glowville-game.html')
  press(p.locator('#choices button').first);assert p.locator('#feedback').inner_text()
  press(p.locator('#next'));assert p.locator('#scene').inner_text()
  assert p.evaluate('localStorage.length + sessionStorage.length')==0 and not c.cookies()
  p.goto(base+'/commercial-studio.html')
  p.locator('#scope-brand').fill('Evaluation fixture');p.locator('#scope-offer').fill('Sample project')
  press(p.locator('#scope-generate'));assert 'Evaluation fixture' in p.locator('#scope-story').input_value()
  # No form submission or transmission: verified local downloadable quote only.
  p.locator('#brief-builder').evaluate('(el)=>el.open=true');p.locator('#brief-project').fill('Evaluation fixture')
  assert 'Evaluation fixture' in p.locator('#brief-preview').input_value()
  assert p.locator('#brief-open-email').get_attribute('href').startswith('mailto:contact@lityfied.com?')
  with p.expect_download() as e:press(p.locator('#brief-download'))
  assert 'Evaluation fixture' in open(e.value.path()).read()
  video=p.locator('video').first;video.evaluate('(el)=>{el.muted=true;return el.play()}')
  p.wait_for_timeout(600);assert video.evaluate('(el)=>el.currentTime')>0
  assert not issues and not outbound,(issues,outbound)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  print('PASS browser',mobile,'family story, local commerce draft and download, video, no CSP errors or egress')
  c.close()
 browser.close()
