from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlparse
import os,json,time
base=os.environ['HOUSE_DELIVERY_BASE'].rstrip('/')
origin=urlparse(base).netloc
prefix='/universe/house-delivery/'
tag=prefix+'house-bumper.vast.xml';media=prefix+'house-bumper.mp4';ident='/universe/lityfied-studio-ident.mp4'
def waitplay(page,path,seconds=.5):
    deadline=time.monotonic()+20
    while time.monotonic()<deadline:
        v=page.locator('#house-demo-player').evaluate('(v)=>({src:v.currentSrc,t:v.currentTime,paused:v.paused,width:v.videoWidth,height:v.videoHeight,duration:v.duration,muted:v.muted})')
        if v['src'].endswith(path) and v['t']>seconds and not v['paused']: return v
        time.sleep(.1)
    raise AssertionError((path,v,page.locator('#house-demo-status').inner_text()))
with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN',os.environ.get('CHROMIUM','/tmp/chromium')),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'],**({'proxy':{'server':os.environ['HTTPS_PROXY']}} if base.startswith('https://') and os.environ.get('HTTPS_PROXY') else {}))
  for mobile in (False,True):
    ctx=browser.new_context(viewport={'width':390 if mobile else 1440,'height':844},is_mobile=mobile,has_touch=mobile,ignore_https_errors=base.startswith('https://'));page=ctx.new_page();requests=[];errors=[];external=[]
    page.on('request',lambda r:requests.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
      if urlparse(r.request.url).netloc==origin:r.continue_()
      else: external.append(r.request.url);r.abort()
    ctx.route('**/*',route)
    resp=page.goto(base+'/watch/advertise',wait_until='domcontentloaded');assert resp.status==200
    page.get_by_role('link',name='Try the bumper player').click()
    expect(page.locator('#house-demo')).to_be_visible(timeout=15000);assert not any(x.endswith((tag,media,ident)) for x in requests)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('#house-demo-start').click();expect(page.locator('#house-demo')).to_have_attribute('data-phase','bumper',timeout=15000)
    v=waitplay(page,media);assert (v['width'],v['height'])==(1280,720) and not v['muted'] and abs(v['duration']-10)<.15, v
    expect(page.locator('#house-demo')).to_have_attribute('data-phase','content',timeout=35000);w=waitplay(page,ident)
    assert not external and not errors,(external,errors)
    assert page.evaluate('localStorage.length===0&&sessionStorage.length===0&&document.cookie===""')
    print(('mobile' if mobile else 'desktop')+' actual next route '+json.dumps({'bumper':v,'ident':w,'external_requests':len(external),'page_errors':len(errors)}),flush=True)
    ctx.close()
  for case in ('skip','tag404','media404','malformed','kids','mindset','live'):
    ctx=browser.new_context(viewport={'width':390,'height':844},ignore_https_errors=base.startswith('https://'));page=ctx.new_page();requests=[];page.on('request',lambda r:requests.append(r.url))
    def fail(r):
      if urlparse(r.request.url).netloc!=origin:r.abort();return
      if case=='tag404' and r.request.url.endswith(tag):r.fulfill(status=404,body='Not found');return
      if case=='media404' and r.request.url.endswith(media):r.fulfill(status=404,body='Not found');return
      if case=='malformed' and r.request.url.endswith(tag):r.fulfill(status=200,content_type='application/xml',body='<VAST version="4.0"><Ad><InLine><MediaFile>https://example.invalid/evil.mp4</MediaFile></InLine></Ad></VAST>');return
      r.continue_()
    ctx.route('**/*',fail)
    if case in ('kids','mindset','live'):
      res=page.goto(base+'/watch/'+case,wait_until='domcontentloaded');assert res.status==200,res.status
      page.wait_for_timeout(800);assert page.locator('#house-demo').count()==0 and not any(prefix in x for x in requests)
      print(case+' route: no house delivery requests',flush=True)
    else:
      res=page.goto(base+'/watch/advertise/demo',wait_until='domcontentloaded');assert res.status==200,res.status
      page.locator('#house-demo-start').click()
      if case=='skip':page.locator('#house-demo-skip').click()
      expect(page.locator('#house-demo')).to_have_attribute('data-phase','content',timeout=18000);waitplay(page,ident)
      print(case+' fallback: '+page.locator('#house-demo-status').inner_text(),flush=True)
    ctx.close()
  browser.close()
