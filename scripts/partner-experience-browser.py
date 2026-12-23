#!/usr/bin/env python3
"""Read-only responsive navigation and family isolation checks, no commerce requests."""
import json, os, sys, urllib.parse
from playwright.sync_api import sync_playwright
origin=os.environ.get('LITYFIED_SMOKE_URL','http://127.0.0.1:4879').rstrip('/')
assert urllib.parse.urlparse(origin).scheme in ('http','https') and urllib.parse.urlparse(origin).path == ''
host=urllib.parse.urlparse(origin).netloc
adult=['/','/es','/pt','/fr','/hi','/ja','/ar','/de','/ko','/id','/watch','/universe/screening-slate.html','/universe/watch-borrowed-door.html','/universe/watch-studio-ident.html','/universe/watch-programming-teaser.html','/universe/watch-programming-episode-one.html','/universe/watch-vespera-seventh-window.html','/play','/universe/arcade-partners.html','/commercial-studio.html','/rights','/invest','/licensing','/press','/creator-lab/landing.html']
family=['/lil-lit','/universe/glowville-lanterns.html','/universe/glowville-game.html']
results=[]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width in (390,1440):
  for path in adult+family:
   context=browser.new_context(viewport={'width':width,'height':860},is_mobile=width==390,has_touch=width==390,reduced_motion='reduce')
   requests=[]; errors=[]
   def intercept(route):
    request=route.request; dest=urllib.parse.urlparse(request.url)
    requests.append((request.method,request.url))
    if request.method not in ('GET','HEAD') or dest.netloc!=host:
      route.abort()
    else: route.continue_()
   context.route('**/*',intercept)
   page=context.new_page(); page.on('pageerror',lambda exc: errors.append(str(exc)))
   try:
    response=page.goto(origin+path,wait_until='domcontentloaded',timeout=20000)
    page.locator('h1').first.wait_for(timeout=5000)
    page.wait_for_timeout(200)
    assert response.status==200, f'HTTP {response.status}'
    info=page.evaluate("""() => ({title:document.title, lang:document.documentElement.lang,dir:document.documentElement.dir,overflow:document.documentElement.scrollWidth-innerWidth,local:localStorage.length,session:sessionStorage.length})""")
    assert info['title'] and info['overflow']<=2, str(info)
    assert not errors, errors
    if path in family:
     assert not [r for r in requests if urllib.parse.urlparse(r[1]).netloc!=host], 'External family resource request'
     assert not [r for r in requests if r[0] not in ('GET','HEAD')], 'Family write request'
     assert not context.cookies() and info['local']==0 and info['session']==0,'Family storage'
     assert page.locator('form,iframe,a[href*="checkout"],a[href*="affiliate"],a[href*="gofundme"],a[href*="/rights"]').count()==0,'Adult commerce or form on family page'
    if path=='/ar':assert info['lang']=='ar' and info['dir']=='rtl',info
    results.append({'width':width,'path':path,'passed':True})
   except Exception as e:
    results.append({'width':width,'path':path,'passed':False,'error':str(e)})
   finally:context.close()
 browser.close()
for x in results:print(json.dumps(x),flush=True)
print('PASS',sum(x['passed'] for x in results),'of',len(results))
sys.exit(not all(x['passed'] for x in results))
