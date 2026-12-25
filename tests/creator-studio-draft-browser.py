"""Real isolated HTTPS browser, actual adult activation/login and exact draft-only SQL. No external data."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,json,subprocess,tempfile,base64,hashlib
D=Path(__file__).resolve().parent
import sys
visible="--default-off" not in sys.argv
with tempfile.TemporaryDirectory() as tls:
 key,cert=Path(tls)/'key.pem',Path(tls)/'cert.pem'
 subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',str(key),'-out',str(cert),'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 spki=subprocess.check_output(['openssl','pkey','-pubin','-outform','DER'],input=subprocess.check_output(['openssl','x509','-in',str(cert),'-pubkey','-noout']))
 pin=base64.b64encode(hashlib.sha256(spki).digest()).decode()
 proc=subprocess.Popen(['node',str(D/'creator-studio-draft-browser-fixture.mjs')],stdout=subprocess.PIPE,text=True,env={**os.environ,'QA_TLS_KEY':str(key),'QA_TLS_CERT':str(cert),'QA_STUDIO_UI_VISIBLE':'true' if visible else 'false'})
 try:
  o=json.loads(proc.stdout.readline());origin=o['origin'];a,b=o['fixtures'];requests=[];outside=[];errors=[]
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-certificate-errors-spki-list='+pin])
   def device(mobile=False):
    c=browser.new_context(viewport={'width':390 if mobile else 1440,'height':900},is_mobile=mobile,has_touch=mobile)
    q=c.new_page();q.on('pageerror',lambda e:errors.append(str(e)))
    def gate(r):
     if not r.request.url.startswith(origin+'/'):outside.append(r.request.url);r.abort();return
     if '/adult/api/studio/' in r.request.url:requests.append((r.request.method,r.request.url.rsplit('/',1)[-1]))
     r.continue_()
    q.route('**/*',gate);q.goto(origin+'/adult/account/index.html');expect(q.locator('#access')).to_be_visible(timeout=20000);expect(q.locator('#studio-metadata')).to_be_hidden();return c,q
   def sign(q,c,who,activate):
    if activate:
     q.get_by_text('Activate or recover with a private invitation').click();f=q.locator('#activate');f.locator('[name=email]').fill(who['email']);f.locator('[name=invite]').fill(who['invite']);f.locator('[name=password]').fill(who['password']);f.locator('[name=adult]').check();f.get_by_role('button').click();expect(q.locator('#message')).to_have_text('Account activated. Sign in using your new password.',timeout=20000)
    f=q.locator('#login');f.locator('[name=email]').fill(who['email']);f.locator('[name=password]').fill(who['password']);f.get_by_role('button').click();expect(q.locator('#workspace')).to_be_visible(timeout=20000);expect(q.locator('#studio-metadata')).to_be_visible(timeout=20000) if visible else expect(q.locator('#studio-metadata')).to_be_hidden()
    ck=[x for x in c.cookies() if x['name']=='__Secure-lityfied_adult'];assert len(ck)==1 and ck[0]['path']=='/adult' and ck[0]['secure'] and ck[0]['httpOnly'] and ck[0]['sameSite']=='Strict'
   def button(q,tag,msg):
    q.locator('#studio-metadata-'+tag).click();expect(q.locator('#studio-metadata-status')).to_have_text(msg,timeout=20000)
   def opt(q):
    expect(q.locator('#studio-metadata-enable')).to_be_disabled();q.locator('#studio-metadata-opt-in').check();button(q,'enable','Private planning storage enabled.')
   def create(q,title,concept):
    q.locator('#studio-metadata-new').click();q.locator('#studio-metadata-title').fill(title);q.locator('#studio-metadata-concept').fill(concept);button(q,'save','Private draft saved.')
   c1,q1=device(True);sign(q1,c1,a,True)
   c2,q2=device(False);sign(q2,c2,b,True)
   c3,q3=device(False);sign(q3,c3,a,False)
   assert requests==[],requests # no studio query merely loading authenticated account
   if not visible:
    for q in (q1,q2,q3):
     expect(q.locator("#studio-metadata-open")).to_be_hidden();assert not q.get_by_role("button",name="Check private draft availability").is_visible()
    assert requests==[] and not outside and not errors,(requests,outside,errors)
    print("PASS default-off actual HTTPS login: whole hosted Studio panel/button hidden for all three adult contexts, zero Studio requests",flush=True);browser.close();sys.exit(0)
   # One disabled authenticated draft-response fixture; no consent or writes shown.
   q1.route(origin+'/adult/api/studio/drafts',lambda r:r.fulfill(status=503,content_type='application/json',body='{"enabled":false,"status":"unavailable"}'))
   button(q1,'open','Hosted private planning drafts are unavailable. Your device-local Studio remains available.');expect(q1.locator('#studio-metadata-consent')).to_be_hidden();expect(q1.locator('#studio-metadata-form')).to_be_hidden();assert requests==[]
   q1.unroute(origin+'/adult/api/studio/drafts')
   button(q1,'retry','Private planning storage is off.');button(q2,'open','Private planning storage is off.')
   opt(q1);opt(q2)
   create(q1,'<b>My private A plan</b>','Original concept A')
   expect(q1.locator('#studio-metadata-list')).to_contain_text('<b>My private A plan</b>');assert q1.locator('#studio-metadata-list b').count()==0
   expect(q2.locator('#studio-metadata-list')).to_have_text('No saved private drafts.')
   create(q2,'Private B plan','Original concept B')
   button(q3,'open','Your private planning drafts loaded.');expect(q3.locator('#studio-metadata-list')).to_contain_text('My private A plan')
   assert 'Private B plan' not in q3.locator('#studio-metadata-list').inner_text()
   q1.get_by_role('button',name='Edit <b>My private A plan</b>').click();q1.locator('#studio-metadata-title').fill('Updated A');button(q1,'save','Private draft saved.')
   q3.get_by_role('button',name='Edit <b>My private A plan</b>').click();q3.locator('#studio-metadata-title').fill('Stale A');button(q3,'save','Your account changed or a save conflicted. Refresh before editing.');expect(q3.locator('#studio-metadata-form')).to_be_hidden()
   button(q3,'retry','Your private planning drafts loaded.');expect(q3.locator('#studio-metadata-list')).to_contain_text('Updated A')
   q1.locator('#studio-metadata-new').click();q1.locator('#studio-metadata-title').fill('Reject sensitive');q1.locator('#studio-metadata-concept').fill('contact fake@example.test');button(q1,'save','The server rejected the draft or its content. Refresh before saving again.');button(q1,'retry','Your private planning drafts loaded.');expect(q1.locator('#studio-metadata-list')).not_to_contain_text('Reject sensitive')
   expect(q3.locator('#studio-metadata-erase')).to_be_disabled();q3.locator('#studio-metadata-erase-confirm').check();button(q3,'erase','Your hosted Studio drafts were erased and private planning storage turned off.')
   button(q1,'refresh','Private planning storage is off.');expect(q1.locator('#studio-metadata-tools')).to_be_hidden()
   button(q2,'refresh','Your private planning drafts loaded.');expect(q2.locator('#studio-metadata-list')).to_contain_text('Private B plan')
   q2.locator('#logout').click();expect(q2.locator('#studio-metadata')).to_be_hidden();expect(q2.locator('#studio-metadata-list')).to_be_empty()
   assert q1.evaluate('localStorage.length===0 && sessionStorage.length===0');assert q3.evaluate('localStorage.length===0 && sessionStorage.length===0')
   assert q1.evaluate('document.documentElement.scrollWidth<=innerWidth+2') and q3.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   child=c1.new_page();family=[]
   child.on('request',lambda r:family.append((r.url,r.all_headers().get('cookie',''))));child.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/family/bubbles-pop/') else r.abort())
   assert child.goto(origin+'/family/bubbles-pop/index.html').status==200
   expect(child.locator('#board button').first).to_be_visible();child.locator('#board button').first.click()
   assert all(u.startswith(origin+'/family/bubbles-pop/') and not cookie for u,cookie in family),family
   assert child.evaluate('document.cookie==="" && localStorage.length===0 && sessionStorage.length===0')
   assert not outside and not errors,(outside,errors)
   assert set(x[1] for x in requests)<= {'drafts','consent','save-draft'},requests
   print('PASS actual localhost HTTPS mobile/desktop two adult accounts + same-account fresh device, explicit availability+consent, draft create/edit, stale revision, privacy denial, erase, logout, no passive Studio requests, no child cookie or requests; no uploads/review/publication, no external requests',flush=True)
   browser.close()
 finally:proc.terminate();proc.wait(timeout=15)
