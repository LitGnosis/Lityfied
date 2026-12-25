from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json,os,subprocess,tempfile,base64,hashlib
D=Path(__file__).resolve().parent
qa_tls=tempfile.TemporaryDirectory();key=Path(qa_tls.name)/'local.key';cert=Path(qa_tls.name)/'local.crt'
subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',str(key),'-out',str(cert),'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
pub=subprocess.check_output(['openssl','x509','-in',str(cert),'-pubkey','-noout'])
spki=subprocess.check_output(['openssl','pkey','-pubin','-outform','DER'],input=pub)
pin=base64.b64encode(hashlib.sha256(spki).digest()).decode()
proc=subprocess.Popen(['node',str(D/'adult-account-browser-fixture.mjs')],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,env={**os.environ,'QA_TLS_KEY':str(key),'QA_TLS_CERT':str(cert)})
try:
 options=json.loads(proc.stdout.readline());origin=options['origin'];f=options['fixture']
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/tmp/lityfied-release-20261222/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-certificate-errors-spki-list='+pin])
  context=browser.new_context(viewport={'width':375,'height':812},has_touch=True,is_mobile=True);page=context.new_page()
  errors=[];external=[];page.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   if r.request.url.startswith(origin+'/'):r.continue_()
   else:external.append(r.request.url);r.abort()
  page.route('**/*',route);page.goto(origin+'/adult/account/index.html');expect(page.locator('#access')).to_be_visible(timeout=20000)
  page.get_by_text('Activate or recover with a private invitation').click()
  form=page.locator('#activate');form.locator('[name=email]').fill(f['email']);form.locator('[name=invite]').fill(f['invite']);form.locator('[name=password]').fill(f['password']);form.locator('[name=adult]').check();form.get_by_role('button').click()
  expect(page.locator('#message')).to_have_text('Account activated. Sign in using your new password.',timeout=15000)
  login=page.locator('#login');login.locator('[name=email]').fill(f['email']);login.locator('[name=password]').fill(f['password']);login.get_by_role('button').click()
  expect(page.locator('#workspace')).to_be_visible(timeout=15000);expect(page.locator('#role')).to_have_text('Client workspace')
  expect(page.locator('#deal-list')).to_contain_text('No assigned projects.');expect(page.locator('#owner')).to_be_hidden();expect(page.locator('#cloud-sync')).to_be_hidden()
  cookies=context.cookies();adult=[c for c in cookies if c['name']=='__Secure-lityfied_adult']
  assert len(adult)==1 and adult[0]['path']=='/adult' and adult[0]['secure'] and adult[0]['httpOnly'] and adult[0]['sameSite']=='Strict'
  assert page.evaluate("document.cookie.includes('__Secure-lityfied_adult')")==False
  family_page=context.new_page();family_page.goto(origin+'/family/qa-fixture');family=json.loads(family_page.locator('body').inner_text());assert family['adultCookieReceived']==False;family_page.close()
  page.get_by_role('button',name='Sign out').click();expect(page.locator('#access')).to_be_visible();expect(page.locator('#workspace')).to_be_hidden()
  assert not [c for c in context.cookies() if c['name']=='__Secure-lityfied_adult'];assert not errors,errors;assert not external,external
  context.close();browser.close()
 print('PASS real mobile-emulated browser invite activation, login, client role, no owner controls, cookie flags and family path isolation, logout, no external requests')
finally:
 proc.terminate();proc.wait(timeout=10);qa_tls.cleanup()
