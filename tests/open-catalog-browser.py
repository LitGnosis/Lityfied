from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from tempfile import TemporaryDirectory
from urllib.parse import urlparse
import json,os,subprocess
ROOT=Path(__file__).resolve().parents[1]/'public'
CSP="default-src 'none';script-src 'self';style-src 'self';img-src 'self';media-src 'self' https://assets.science.nasa.gov https://svs.gsfc.nasa.gov;connect-src 'self';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'"
REMOTE='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014313/Cosmic_Cycles-The_Sun_Concert_50mbps.webm'
manifest_path='/universe/open-catalog/reviewed-catalog.json'
fixture_rights={'status':'verified-public-domain','basis':'Synthetic test fixture only; not an actual rights assertion','attribution':'Synthetic test credit','sourceUrl':'https://science.nasa.gov/svs/svs-faq/','reviewedAt':'2026-12-24'}
fixture1={'id':'cosmic-cycles-sun','title':'Synthetic test visual','year':2026,'kind':'visualization','description':'This is test metadata only, not a public catalog title.','officialPage':'https://science.nasa.gov/svs/cosmic-cycles-1-the-sun/','rights':fixture_rights,'runtimeSeconds':639.572,'playback':{'type':'reviewed-remote-silent-video','src':REMOTE,'verifiedSilent':True,'resolution':'1080p'}}
fixture2={'id':'fixture-source','title':'Review-only learning source','year':2026,'kind':'education','description':'Fixture source link; no local video.','officialPage':'https://science.nasa.gov/svs/svs-faq/','rights':fixture_rights,'poster':'/universe/open-catalog/assets/nonexistent-test.webp'}
class H(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',CSP);self.send_header('Referrer-Policy','no-referrer');super().end_headers()
 def do_GET(self):
  if self.path=='/watch/open-catalog':self.path='/universe/open-catalog.html'
  super().do_GET()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=ROOT));Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
try:
 with TemporaryDirectory() as tmp,sync_playwright() as p:
  # Generate only a short silent solid-color fixture to verify actual decoding.
  # Never network-fetch NASA or any third-party media in this test.
  video=Path(tmp)/'silent-fixture.webm'
  subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=blue:s=1280x720:r=1','-t','640','-an','-c:v','libvpx','-y',str(video)],check=True)
  bytes_=video.read_bytes()
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
  for mobile in [False,True]:
   context=b.new_context(viewport={'width':390 if mobile else 1366,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
   page=context.new_page();errors=[];external=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   def route(r):
    u=r.request.url
    if u.startswith(origin):r.continue_()
    elif u==REMOTE:
     # Actual requested URL observed, but network deliberately intercepted;
     # a locally generated silent test fixture checks playback UI only.
     external.append({'url':u,'referer':r.request.headers.get('referer'),'cookie':r.request.headers.get('cookie'),'origin':r.request.headers.get('origin')})
     r.fulfill(status=200,headers={'content-type':'video/webm','access-control-allow-origin':'*','content-length':str(len(bytes_)),'accept-ranges':'bytes'},body=bytes_)
    else:raise AssertionError('Unexpected external request '+u)
   page.route('**/*',route)
   page.goto(origin+'/watch/open-catalog');expect(page.locator('#catalog-count')).to_have_text('3 reviewed titles')
   expect(page.locator('.title-card img')).to_have_count(3)
   assert not external
   def empty_manifest(r):
    r.fulfill(status=200,content_type='application/json',body=json.dumps({'schema':'lityfied-open-catalog/v1','entries':[]}))
   page.route('**'+manifest_path,empty_manifest);page.reload()
   expect(page.locator('#catalog-count')).to_have_text('0 reviewed titles')
   expect(page.locator('#catalog-empty')).to_contain_text('No sound-accompanied programs')
   assert not external
   page.unroute('**'+manifest_path,empty_manifest)
   def manifest(r):
    r.fulfill(status=200,content_type='application/json',body=json.dumps({'schema':'lityfied-open-catalog/v1','entries':[fixture1,fixture2]}))
   page.route('**'+manifest_path,manifest)
   page.reload();expect(page.locator('#catalog-count')).to_have_text('1 reviewed title')
   expect(page.locator('.title-card')).to_have_count(1)
   expect(page.locator('.poster-fallback')).to_have_count(1)
   expect(page.locator('#catalog-cosmic-cycles-sun')).to_contain_text('1080p (source metadata)')
   expect(page.locator('#catalog-cosmic-cycles-sun')).to_contain_text('10:40')
   expect(page.locator('#catalog-cosmic-cycles-sun')).to_contain_text('Synthetic test credit')
   assert not external and page.locator('video').count()==0
   assert page.locator('#catalog-fixture-source').count()==0
   link=page.locator('#catalog-cosmic-cycles-sun').get_by_role('link',name='Open official source page',exact=False)
   assert link.get_attribute('rel')=='noopener noreferrer' and link.get_attribute('referrerpolicy')=='no-referrer'
   page.locator('#catalog-search').fill('missing');expect(page.locator('#catalog-count')).to_have_text('0 reviewed titles');expect(page.locator('#catalog-empty')).to_contain_text('No reviewed titles match')
   page.locator('#catalog-clear').click();expect(page.locator('#catalog-count')).to_have_text('1 reviewed title')
   page.locator('#catalog-availability').select_option('playable');expect(page.locator('#catalog-count')).to_have_text('1 reviewed title')
   page.get_by_role('button',name='Play with music: Synthetic test visual').click()
   expect(page.locator('video')).to_have_count(1)
   page.wait_for_function("()=>{const v=document.querySelector('video');return v&&v.readyState>=2&&v.currentTime>0}",timeout=12000)
   assert page.locator('video').evaluate("v=>v.muted&&v.crossOrigin==='anonymous'&&v.preload==='none'&&!v.autoplay")
   page.wait_for_function("()=>{const a=document.querySelector('.visual-soundtrack audio');return a&&a.readyState>=2&&!a.paused}",timeout=12000)
   assert len(external)>=1 and all(not r['referer'] and not r['cookie'] for r in external),external
   page.get_by_role('button',name='Close video: Synthetic test visual').click();expect(page.locator('video')).to_have_count(0)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   page.unroute('**'+manifest_path,manifest)
   def invalid(r):
    e={**fixture1,'rights':{**fixture_rights,'status':'pending'}}
    r.fulfill(status=200,content_type='application/json',body=json.dumps({'schema':'lityfied-open-catalog/v1','entries':[e]}))
   page.route('**'+manifest_path,invalid);page.reload()
   expect(page.locator('#catalog-count')).to_have_text('Catalog unavailable');expect(page.locator('.title-card')).to_have_count(0)
   assert not errors,errors
   print('PASS', 'mobile' if mobile else 'desktop','empty manifest, strict review validation, poster fallback, source credits, filters, explicit anonymous/no-referrer playback, actual verified visual and default accompaniment decoded, close, pending fails closed; no real external media fetched')
   context.close()
  b.close()
finally:server.shutdown()
