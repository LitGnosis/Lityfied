"""Private, disposable real browser UI QA for the existing account workspace."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from urllib.parse import urlsplit
import os,json,subprocess,tempfile,base64,hashlib
D=Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as tls:
    key,cert=Path(tls)/'key.pem',Path(tls)/'cert.pem'
    subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',str(key),'-out',str(cert),'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    pub=subprocess.check_output(['openssl','x509','-in',str(cert),'-pubkey','-noout'])
    spki=subprocess.check_output(['openssl','pkey','-pubin','-outform','DER'],input=pub)
    pin=base64.b64encode(hashlib.sha256(spki).digest()).decode()
    proc=subprocess.Popen(['node',str(D/'cloud-sync-ui-browser-fixture.mjs')],stdout=subprocess.PIPE,text=True,env={**os.environ,'QA_TLS_KEY':str(key),'QA_TLS_CERT':str(cert)})
    try:
        o=json.loads(proc.stdout.readline());origin=o['origin'];a,b=o['fixtures'];errors=[];external=[];requests=[]
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--ignore-certificate-errors-spki-list='+pin])
            def device(mobile):
                c=browser.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile)
                page=c.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
                def route(r):
                    if r.request.url.startswith(origin+'/'):
                        if '/adult/api/cloud-sync/' in r.request.url:requests.append((r.request.method,r.request.url.split('/')[-1],r.request.post_data_json if r.request.method=='POST' else None))
                        r.continue_()
                    else:external.append(urlsplit(r.request.url).hostname);r.abort()
                page.route('**/*',route);page.goto(origin+'/adult/account/index.html');expect(page.locator('#access')).to_be_visible(timeout=20000);expect(page.locator('#cloud-sync')).to_be_hidden();return c,page
            def sign(pg,c,f,activate):
                if activate:
                    pg.get_by_text('Activate or recover with a private invitation').click();form=pg.locator('#activate');form.locator('[name=email]').fill(f['email']);form.locator('[name=invite]').fill(f['invite']);form.locator('[name=password]').fill(f['password']);form.locator('[name=adult]').check();form.get_by_role('button').click();expect(pg.locator('#message')).to_have_text('Account activated. Sign in using your new password.',timeout=15000)
                form=pg.locator('#login');form.locator('[name=email]').fill(f['email']);form.locator('[name=password]').fill(f['password']);form.get_by_role('button').click();expect(pg.locator('#workspace')).to_be_visible(timeout=15000);expect(pg.locator('#cloud-sync')).to_be_visible(timeout=15000);expect(pg.locator('#owner')).to_be_hidden()
                ck=[x for x in c.cookies() if x['name']=='__Secure-lityfied_adult'];assert len(ck)==1 and ck[0]['path']=='/adult' and ck[0]['secure'] and ck[0]['httpOnly'] and ck[0]['sameSite']=='Strict'
            def click_status(pg,locator,text):
                pg.locator(locator).click();expect(pg.locator('#sync-status')).to_have_text(text,timeout=15000)
            def open_(pg,enabled):
                click_status(pg,'#sync-open','Private account state loaded.' if enabled else 'Sync is currently off.')
            def opt(pg):
                expect(pg.locator('#sync-enable')).to_be_disabled();pg.locator('#sync-opt-in').check();click_status(pg,'#sync-enable','Private sync enabled.');expect(pg.locator('#sync-tools')).to_be_visible()
            c1,p1=device(True);sign(p1,c1,a,True)
            c2,p2=device(False);sign(p2,c2,b,True)
            c3,p3=device(False);sign(p3,c3,a,False)
            assert all(m=='GET' and action=='status' for m,action,_ in requests),requests
            open_(p1,False);open_(p2,False);opt(p1);opt(p2)
            expect(p1.locator('#sync-watch-title option')).to_have_count(23)
            expect(p1.locator('#sync-channel option')).to_have_count(6)
            p1.locator('#sync-watch-title').select_option('cosmic-cycles-moon');click_status(p1,'#sync-watch-form button','Title saved.')
            expect(p1.locator('#sync-watch-list')).to_contain_text('The Moon')
            p1.locator('#sync-channel').select_option('space');p1.locator('#sync-slot').select_option(index=1);slot=p1.locator('#sync-slot').input_value()
            click_status(p1,'#sync-reminder-form button','Program time saved.')
            expect(p1.locator('#sync-reminder-list')).to_contain_text('Lityfied Space Visuals')
            p1.locator('#sync-shards').fill('37');click_status(p1,'#sync-shard-form button','Private shard count saved.')
            expect(p1.locator('#sync-shard-list')).to_contain_text('37 (self-reported)')
            p1.get_by_role('button',name='Day 30',exact=True).click();expect(p1.locator('#sync-status')).to_have_text('Day 30 updated.');expect(p1.get_by_role('button',name='Day 30',exact=True)).to_have_attribute('aria-pressed','true');expect(p1.locator('#sync-day-count')).to_have_text('1 of 30 days complete')
            # Fresh device A2 reads all four without browser local storage import.
            open_(p3,True)
            for loc,txt in [('#sync-watch-list','The Moon'),('#sync-reminder-list','Lityfied Space Visuals'),('#sync-shard-list','37 (self-reported)'),('#sync-day-count','1 of 30 days complete')]:expect(p3.locator(loc)).to_contain_text(txt)
            expect(p3.get_by_role('button',name='Day 30',exact=True)).to_have_attribute('aria-pressed','true')
            click_status(p2,'#sync-refresh','Account state refreshed.')
            for loc in ['#sync-watch-list','#sync-reminder-list','#sync-shard-list']:expect(p2.locator(loc)).to_have_text('Nothing saved.')
            expect(p2.locator('#sync-day-count')).to_have_text('0 of 30 days complete')
            p2.locator('#sync-shards').fill('4');click_status(p2,'#sync-shard-form button','Private shard count saved.')
            expect(p2.locator('#sync-shard-list')).to_contain_text('4 (self-reported)')
            # UI stale-revision conflict; A resets the day, A2 attempts stale toggle.
            p1.get_by_role('button',name='Day 30',exact=True).click();expect(p1.locator('#sync-day-count')).to_have_text('0 of 30 days complete')
            p3.get_by_role('button',name='Day 30',exact=True).click();expect(p3.locator('#sync-status')).to_have_text('Your account changed on another device. Refreshed; review before trying again.')
            expect(p3.get_by_role('button',name='Day 30',exact=True)).to_have_attribute('aria-pressed','false')
            p3.get_by_role('button',name='Remove Cosmic Cycles: The Moon').click();expect(p3.locator('#sync-status')).to_have_text('Title removed.');expect(p3.locator('#sync-watch-list')).to_have_text('Nothing saved.')
            p3.locator('#sync-reminder-list button').click();expect(p3.locator('#sync-status')).to_have_text('Program time removed.');expect(p3.locator('#sync-reminder-list')).to_have_text('Nothing saved.')
            expect(p3.locator('#sync-erase')).to_be_disabled();p3.locator('#sync-erase-confirm').check();click_status(p3,'#sync-erase','Cloud data erased. Private sync is off.');expect(p3.locator('#sync-tools')).to_be_hidden()
            click_status(p1,'#sync-refresh','Account state refreshed.');expect(p1.locator('#sync-tools')).to_be_hidden();expect(p1.locator('#sync-consent')).to_be_visible()
            click_status(p2,'#sync-refresh','Account state refreshed.');expect(p2.locator('#sync-shard-list')).to_contain_text('4 (self-reported)')
            p2.locator('#sync-erase-confirm').check();click_status(p2,'#sync-erase','Cloud data erased. Private sync is off.')
            # The actual child game receives no adult cookie/requests/storage.
            child=c1.new_page();family=[]
            child.on('request',lambda r:family.append((r.url,r.all_headers().get('cookie',''))))
            child.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/family/bubbles-pop/') else r.abort())
            assert child.goto(origin+'/family/bubbles-pop/index.html').status==200
            expect(child.locator('#board button').first).to_be_visible();child.locator('#board button').first.click()
            assert all(u.startswith(origin+'/family/bubbles-pop/') and not c for u,c in family)
            assert child.evaluate("({cookie:document.cookie,local:localStorage.length,session:sessionStorage.length,sw:!!navigator.serviceWorker.controller})")=={'cookie':'','local':0,'session':0,'sw':False}
            assert child.locator('script[src]').count()==1 and child.locator('form,input[type=email],iframe').count()==0
            for pg,c in [(p1,c1),(p2,c2),(p3,c3)]:
                assert pg.evaluate('localStorage.length===0 && sessionStorage.length===0')
                assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
                pg.get_by_role('button',name='Sign out').click();expect(pg.locator('#access')).to_be_visible();expect(pg.locator('#cloud-sync')).to_be_hidden()
                assert not [x for x in c.cookies() if x['name']=='__Secure-lityfied_adult']
                assert pg.locator('#sync-watch-list li').count()==0 and pg.locator('#sync-shard-list li').count()==0
            writes=[v for m,act,v in requests if m=='POST' and act=='mutate']
            assert len(writes)==9 and all(set(x)=={'operation','item','startAt','value','generation','revision','event'} for x in writes),len(writes)
            assert any(x['operation']=='reminder' and str(x['startAt'])==slot for x in writes)
            assert not errors,errors;assert not external,external
            browser.close()
        print('PASS actual UI: 2 invited adults, 3 independent browser contexts, explicit opt-in, 23 reviewed titles, 6 channels, 4 metadata types, stale revision conflict, remove/erase, logout, mobile overflow and real child game isolation; no external requests, local storage, session storage, or journal text.')
    finally:
        proc.terminate();proc.wait(timeout=10)
