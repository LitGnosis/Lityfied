"""Run against the combined, isolated Next Watch build; no customer accounts, charges or production probing."""
import copy,json,os,urllib.request
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
base=os.environ.get('LITYFIED_WATCH_APP_LOCAL','http://127.0.0.1:34821').rstrip('/')
assert urlsplit(base).hostname in ('127.0.0.1','localhost'),'Use an isolated local Next build only'
root=Path(__file__).resolve().parents[1]/'public'
mounts=['watch-app-shell','watch-app-hero','watch-app-rails','watch-app-live','watch-app-theater']
modules=sorted('/'+str(p.relative_to(root)).replace('\\','/') for p in (root/'universe/watch-app').rglob('*') if p.suffix in ('.mjs','.js'))
assert len(modules)>=4,'Combined native Watch modules are required'
family=['/watch/kids','/universe/glowville-lanterns.html','/lil-lit','/universe/lil-lit.html','/universe/glowville-game.html']+['/'+str(p.relative_to(root)).replace('\\','/') for p in sorted((root/'family').rglob('index.html'))]
assert len(family)>=15
with urllib.request.urlopen(base+'/api/watch/live/guide',timeout=10) as response:
 guide=json.load(response);assert response.headers.get('Cache-Control')=='no-store';assert not response.headers.get('Set-Cookie')
malicious=copy.deepcopy(guide);malicious['channels'][0]['now_playing']['title']='<img src="https://example.com/watch-xss" onerror="window.__watchXss=1">';malicious['channels'][0]['now_playing']['poster_url']='https://example.com/watch-xss.webp';malicious['channels'][0]['now_playing']['media_url']='https://example.com/watch-xss.mp4'
audit='''(()=>{window.__boundary={reads:[],writes:[],plays:[],violations:[]};for(const name of ['getItem','setItem','removeItem','clear']){const old=Storage.prototype[name];Storage.prototype[name]=function(...args){const kind=this===localStorage?'local':this===sessionStorage?'session':'other';window.__boundary[name==='getItem'?'reads':'writes'].push([kind,name,String(args[0]??'')]);return old.apply(this,args);};}const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(...args){window.__boundary.plays.push(this.currentSrc||this.src||'no source');return play.apply(this,args);};document.addEventListener('securitypolicyviolation',e=>window.__boundary.violations.push([e.violatedDirective,e.blockedURI]));})();'''
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
 for mobile in (False,True):
  ctx=browser.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile,reduced_motion='reduce')
  ctx.add_init_script(audit);page=ctx.new_page();requests=[];outside=[];errors=[];bad=[False]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append((r.method,r.resource_type,r.url)))
  def route(r):
   u=urlsplit(r.request.url)
   if r.request.url.startswith(base+'/'):
    if bad[0] and u.path=='/api/watch/live/guide':return r.fulfill(status=200,content_type='application/json',body=json.dumps(malicious))
    return r.continue_()
   if u.scheme in ('blob','data'):return r.continue_()
   outside.append(r.request.url);return r.abort()
  ctx.route('**/*',route)
  def visit(url):
   response=page.goto(base+url,wait_until='domcontentloaded');assert response and response.status==200,url
   h=response.headers;assert h.get('x-frame-options')=='DENY',url
   assert h.get('referrer-policy')=='no-referrer',url
   assert 'camera=()' in h.get('permissions-policy','') and 'microphone=()' in h.get('permissions-policy','') and 'payment=()' in h.get('permissions-policy',''),url
   assert not h.get('set-cookie'),url
   return h
  def proof():return page.evaluate('window.__boundary')
  def assert_reads_only():
   assert not [r for r in requests if r[0]!='GET'],requests
   assert not outside,outside;assert not errors,errors;assert not proof()['violations'],proof()['violations']
  # Fresh anonymous Watch; no save permission, external requests or playback.
  h=visit('/watch');assert "connect-src 'self'" in h['content-security-policy'];assert "frame-ancestors 'none'" in h['content-security-policy']
  for mid in mounts:assert page.locator('#'+mid).count()==1,mid
  expect(page.locator('#watch-app-hero')).to_contain_text('The Borrowed Door');expect(page.locator('#watch-app-rails')).to_contain_text('Original worlds')
  page.locator('#watch-app-live').scroll_into_view_if_needed();expect(page.locator('#watch-app-live .watch-live-status')).to_contain_text('synchronized',timeout=15000)
  assert proof()['writes']==[] and proof()['plays']==[],proof();assert ctx.cookies()==[]
  assert not [r for r in requests if r[1] in ('fetch','xhr') and urlsplit(r[2]).path!='/api/watch/live/guide'],requests
  assert not [r for r in requests if r[1]=='media'],requests
  assert_reads_only()
  # Explicit opt-in retains only the existing title-progress key; no new account profile.
  remember=page.locator('[data-screening-progress] [data-remember]');assert remember.count()==1
  remember.evaluate("e=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}");remember.check();expect(remember).to_be_checked()
  assert page.evaluate("JSON.parse(localStorage.getItem('lityfied.screening-progress.v1')).enabled===true")
  assert {w[2] for w in proof()['writes']}=={'lityfied.screening-progress.v1'},proof()['writes']
  # Ensure legacy user-authorized progress is not read or modified by any child route (same origin and context).
  for url in family:
   requests.clear();outside.clear();errors.clear();h=visit(url);csp=h.get('content-security-policy','')
   assert "default-src 'none'" in csp and "connect-src 'none'" in csp and "worker-src 'none'" in csp and "frame-ancestors 'none'" in csp,url
   assert h.get('cache-control')=='no-store',url
   assert page.locator('[id^=watch-app-],script[src*="/watch-app/"],link[href*="/watch-app/"],a[href="/watch/advertise"],.watch-house-offers,.watch-phone-links').count()==0,url
   assert proof()['reads']==proof()['writes']==proof()['plays']==[],(url,proof());assert ctx.cookies()==[]
   assert not [r for r in requests if r[1] in ('fetch','xhr','media')],(url,requests);assert_reads_only()
  # Deliberately create inert mock mount nodes and load the new modules on the local family fixture.
  # A regression in pathname guards must fail even if an app script is accidentally included later.
  requests.clear();outside.clear();errors.clear();visit('/watch/kids')
  result=page.evaluate('''async({ids,modules})=>{for(const id of ids){const node=document.createElement('div');node.id=id;document.body.append(node);}await Promise.all(modules.map(url=>import(url)));await new Promise(r=>setTimeout(r,350));const fake=document.createElement('button');fake.dataset.watchAppPlay='borrowed-door';document.body.append(fake);fake.click();return ids.map(id=>[id,document.getElementById(id).childElementCount,document.getElementById(id).textContent]);}''',{'ids':mounts,'modules':modules});assert all(n==0 and not text for _,n,text in result),result
  assert proof()['reads']==proof()['writes']==proof()['plays']==[],proof();assert not [r for r in requests if r[1] in ('fetch','xhr','media')],requests;assert_reads_only()
  # Untrusted EPG payload must fail closed, never mount a remote poster or playable URI.
  requests.clear();outside.clear();errors.clear();bad[0]=True;visit('/watch');page.locator('#watch-app-live').scroll_into_view_if_needed()
  expect(page.locator('#watch-app-live .watch-live-status')).to_contain_text('unavailable',timeout=15000)
  assert page.evaluate('window.__watchXss===undefined');assert page.locator('#watch-app-live .watch-live-card').count()==0;assert not any('watch-xss' in r[2] for r in requests),requests;assert proof()['plays']==[]
  remember=page.locator('[data-screening-progress] [data-remember]');remember.evaluate("e=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}");remember.uncheck();assert page.evaluate("localStorage.getItem('lityfied.screening-progress.v1')===null")
  assert_reads_only();ctx.close();print(('mobile' if mobile else 'desktop')+' PASS native mounts, no passive playback/egress/storage, explicit local consent, all family routes + deliberate guard imports, malicious guide fail-closed')
 browser.close()
