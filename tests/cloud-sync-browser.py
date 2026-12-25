"""Disposable real browser cross-account sync gate, or explicitly authorized hosted QA.
Requires installed Python Playwright and Chromium; no provider credentials printed.
The account browser route performs invitation activation and sign-in.
Cloud operations are emitted from the browser's authenticated same-origin context.
This is API behavior, not evidence of a cloud-sync customer UI or digest delivery.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlsplit
import os, json, subprocess, tempfile, base64, hashlib, uuid
D=Path(__file__).resolve().parent
proc=None
tls=None
args=['--no-sandbox','--disable-dev-shm-usage']
if os.environ.get('CLOUD_SYNC_QA_MODE')=='hosted':
    # Never test on actual customer accounts. Operator-created, dedicated disposable QA users only.
    # Require explicit acknowledgement because this test writes and erases their state.
    assert os.environ.get('CLOUD_SYNC_QA_DISPOSABLE_ACCOUNTS')=='YES'
    options=json.loads(os.environ['CLOUD_SYNC_QA_INPUT_JSON'])
    assert urlsplit(options['origin']).scheme=='https'
    assert urlsplit(options['origin']).hostname in ('lityfied.com',)
else:
    tls=tempfile.TemporaryDirectory()
    key,cert=Path(tls.name)/'key.pem',Path(tls.name)/'cert.pem'
    subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',str(key),'-out',str(cert),'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    pub=subprocess.check_output(['openssl','x509','-in',str(cert),'-pubkey','-noout'])
    spki=subprocess.check_output(['openssl','pkey','-pubin','-outform','DER'],input=pub)
    args+=['--ignore-certificate-errors-spki-list='+base64.b64encode(hashlib.sha256(spki).digest()).decode()]
    proc=subprocess.Popen(['node',str(D/'cloud-sync-browser-fixture.mjs')],stdout=subprocess.PIPE,text=True,env={**os.environ,'QA_TLS_KEY':str(key),'QA_TLS_CERT':str(cert)})
try:
    if proc: options=json.loads(proc.stdout.readline())
    origin=options['origin'].rstrip('/')
    a,b=options['fixtures'];assert a['email']!=b['email']
    assert all(f.get('invite') and f.get('password') for f in (a,b)), 'fresh operator-issued invitations required'
    checks=0
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),headless=True,args=args)
        contexts=[];errors=[];external=[]
        def device(mobile=False):
            c=browser.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile)
            contexts.append(c);pg=c.new_page();pg.on('pageerror',lambda e:errors.append(str(e)))
            def route(r):
                if r.request.url.startswith(origin+'/'):r.continue_()
                else:external.append(urlsplit(r.request.url).hostname);r.abort()
            pg.route('**/*',route);pg.goto(origin+'/adult/account/index.html');expect(pg.locator('#access')).to_be_visible(timeout=20000);return c,pg
        def activation(pg,f):
            pg.get_by_text('Activate or recover with a private invitation').click()
            form=pg.locator('#activate');form.locator('[name=email]').fill(f['email']);form.locator('[name=invite]').fill(f['invite']);form.locator('[name=password]').fill(f['password']);form.locator('[name=adult]').check();form.get_by_role('button').click()
            expect(pg.locator('#message')).to_have_text('Account activated. Sign in using your new password.',timeout=15000)
        def login(pg,f,c):
            form=pg.locator('#login');form.locator('[name=email]').fill(f['email']);form.locator('[name=password]').fill(f['password']);form.get_by_role('button').click()
            expect(pg.locator('#workspace')).to_be_visible(timeout=15000);expect(pg.locator('#role')).to_have_text('Adult player account');expect(pg.locator('#owner')).to_be_hidden()
            ck=[x for x in c.cookies() if x['name']=='__Secure-lityfied_adult'];assert len(ck)==1 and ck[0]['path']=='/adult' and ck[0]['secure'] and ck[0]['httpOnly'] and ck[0]['sameSite']=='Strict'
            assert not pg.evaluate("document.cookie.includes('__Secure-lityfied_adult')")
        def call(pg,action,code=200,data=None):
            global checks
            out=pg.evaluate("""async ({action,data})=>{const r=await fetch('/adult/api/cloud-sync/'+action,{method:data===null?'GET':'POST',credentials:'same-origin',cache:'no-store',...(data===null?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});return {code:r.status,cache:r.headers.get('cache-control'),value:await r.json()}}""",{'action':action,'data':data})
            assert out['code']==code, (action,code,out['code'])
            assert 'no-store' in out['cache'] and 'private' in out['cache']
            checks+=1
            return out['value']
        c0,anon=device(True);call(anon,'state',401);s=call(anon,'status');assert s['enabled'] and not s['reflection_text_synced'] and not s['background_reminders'];c0.close()
        c1,p1=device(True);activation(p1,a);login(p1,a,c1)
        c2,p2=device(False);activation(p2,b);login(p2,b,c2)
        c3,p3=device(False);login(p3,a,c3)
        keys=['watchlist','reminders','passport_shards','reflection_days']
        for pg in (p1,p2,p3):
            state=call(pg,'state');assert not state['opted_in'] and all(state[k]==[] for k in keys)
        for pg in (p1,p2):call(pg,'consent',data={'generation':0,'enable':True})
        def record(op,item,val,start=None,g=0,rev=0):
            return {'operation':op,'item':item,'value':val,'startAt':start,'generation':g,'revision':rev,'event':str(uuid.uuid4())}
        events=[record('watchlist',options['watchItem'],1),record('reminder',options['channel'],1,options['startAt']),record('shards','discernment-arcade',37),record('reflection','30',1)]
        for e in events:
            assert call(p1,'mutate',data=e)['status']=='saved'
            assert call(p1,'mutate',data=e)['status']=='duplicate'
        x=call(p3,'state');assert all(len(x[k])==1 for k in keys)
        assert x['watchlist'][0]['item_slug']==options['watchItem']
        assert x['reminders'][0]['start_ms']==options['startAt']
        assert x['passport_shards'][0]['local_shards']==37 and x['passport_shards'][0]['verification']=='self_reported'
        assert x['reflection_days']==[{'day_number':30,'completed':True,'revision':1}]
        y=call(p2,'state');assert all(y[k]==[] for k in keys)
        assert call(p2,'mutate',data=record('shards','discernment-arcade',4))['status']=='saved'
        assert call(p1,'state')['passport_shards'][0]['local_shards']==37
        call(p1,'mutate',400,{**events[3],'text':'PRIVATE QA MUST NOT SYNC'})
        call(p1,'mutate',400,{**events[0],'account_id':'B'})
        call(p1,'mutate',400,record('shards','lil-lit-kids',1))
        assert call(p3,'consent',data={'generation':0,'enable':False})['generation']==1
        x=call(p1,'state');assert not x['opted_in'] and all(x[k]==[] for k in keys)
        call(p1,'consent',409,{'generation':0,'enable':True})
        assert call(p2,'state')['passport_shards'][0]['local_shards']==4
        call(p2,'consent',data={'generation':0,'enable':False})
        # Actual shipped family page in a signed-in browser, no adult API or cookie.
        fam=c1.new_page();family_requests=[];family_cookies=[]
        fam.on('request',lambda r:(family_requests.append(r.url),family_cookies.append(r.all_headers().get('cookie',''))))
        fam.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/family/bubbles-pop/') else r.abort())
        rsp=fam.goto(origin+'/family/bubbles-pop/index.html');assert rsp.status==200
        expect(fam.locator('h1')).to_have_text('Bubbles Pop')
        expect(fam.locator('#board button').first).to_be_visible(timeout=10000)
        fam.locator('#board button').first.click()
        assert all(u.startswith(origin+'/family/bubbles-pop/') for u in family_requests),family_requests
        assert all(not c for c in family_cookies) and not c1.cookies([origin+'/family/bubbles-pop/index.html'])
        assert fam.evaluate("({cookie:document.cookie,local:localStorage.length,session:sessionStorage.length,sw:!!navigator.serviceWorker.controller})")=={'cookie':'','local':0,'session':0,'sw':False}
        assert fam.locator('script[src]').count()==1 and fam.locator('form,input[type=email],iframe').count()==0
        for pg in (p1,p2,p3):
            pg.get_by_role('button',name='Sign out').click();expect(pg.locator('#access')).to_be_visible();call(pg,'state',401)
        assert not external,external
        assert not errors,errors
        browser.close()
    mode='hosted' if not proc else 'disposable PGlite'
    print(f'PASS {checks} authenticated HTTP browser checks, 2 invited adults, 3 separate device contexts, 4 synced metadata classes, consent erasure, actual family game isolation; provider={mode}')
finally:
    if proc:proc.terminate();proc.wait(timeout=10)
    if tls:tls.cleanup()
