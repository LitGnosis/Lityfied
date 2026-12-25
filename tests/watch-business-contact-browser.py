"""Public inquiry mailto QA; local draft only, never opens email app or sends."""
import os
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect
base=os.environ.get('LITYFIED_CONTACT_BASE','http://127.0.0.1:4261').rstrip('/')
local=urlsplit(base).hostname in ('127.0.0.1','localhost')
assert local or base=='https://lityfied.com'
contact='contact@lityfied.com'
paths=['/policies','/partners','/es/partners','/pt/partners','/fr/partners','/hi/partners','/ja/partners','/commercial-studio.html','/licensing','/studio-licensing','/rights','/wholesale','/events','/deals','/invest','/watch/advertise','/press','/global','/es/global','/guild','/trust']
legal={'hello@litgnosis.com','support@litgnosis.com','publishing@litgnosis.com','licensing@litgnosis.com','partnerships@litgnosis.com'}
def is_contact(href):
 u=urlsplit(href)
 return u.scheme=='mailto' and u.path==contact
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or p.chromium.executable_path,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width in (390,1440):
  context=b.new_context(viewport={'width':width,'height':900},is_mobile=width==390,has_touch=width==390)
  page=context.new_page();errors=[];write_attempts=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  def gate(route):
   if route.request.method not in ('GET','HEAD'):
    write_attempts.append(route.request.method);route.abort()
   elif not route.request.url.startswith(base+'/'): route.abort()
   else: route.continue_()
  page.route('**/*',gate)
  for path in paths:
   response=page.goto(base+path,wait_until='domcontentloaded')
   assert response and response.status==200,path
   links=page.locator('a[href^="mailto:"]').evaluate_all('els=>els.map(a=>a.href)')
   assert any(is_contact(href) for href in links),path
   for href in links:
    u=urlsplit(href)
    if u.path==contact or u.path in legal:
     assert 'cc' not in parse_qs(u.query) and 'bcc' not in parse_qs(u.query),(path,href)
    assert u.path.lower()!='litgnosisllc@gmail.com',path
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),path
   if path=='/partners' and local:
    page.locator('#partner-form').wait_for(state='visible')
    page.locator('#partner-org').fill('Local synthetic test only')
    page.locator('#partner-lane').select_option(index=1)
    page.locator('#partner-summary').fill('Private local QA draft; nothing should be sent.')
    page.locator('#partner-adult').check()
    page.locator('#partner-form button[type=submit]').click()
    expect(page.locator('#partner-result')).to_be_visible()
    u=urlsplit(page.locator('#partner-mail').get_attribute('href'))
    assert u.path==contact and 'cc' not in parse_qs(u.query) and 'bcc' not in parse_qs(u.query)
   if path=='/policies':
    assert 'hello@litgnosis.com' in page.locator('#support').inner_text()
    assert 'support@litgnosis.com' in page.locator('#support').inner_text()
    assert 'forwarded directly' in page.locator('#support').inner_text()
  assert not errors and not write_attempts,(errors,write_attempts)
  print('PASS',width,len(paths),'contact surfaces, exact branded recipient, no copied/hidden recipient, no raw Gmail, no overflow, no POST or external email',flush=True)
  context.close()
 b.close()
