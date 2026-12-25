"""Actual frontend browser smoke using the apex route handler plus /watch rewrite.
No external media is loaded; source choice is verified separately by player tests."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,threading,subprocess,json,re
repo=Path(__file__).resolve().parents[1];root=repo/'public'
script="import {GET} from './app/route.ts';const r=await GET(new Request('https://lityfied.com/')); console.log(JSON.stringify({headers:Object.fromEntries(r.headers),body:await r.text()}));"
apex=json.loads(subprocess.check_output(['node','--input-type=module','-e',script],cwd=repo))
class H(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(root),**kw)
 def do_GET(self):
  path=self.path.split('?')[0]
  if path=='/':
   self.send_response(200)
   for k,v in apex['headers'].items():self.send_header(k,v)
   self.end_headers();self.wfile.write(apex['body'].encode());return
  if path=='/api/watch/live/guide':
   body=subprocess.check_output(['node','--input-type=module','-e',"import {buildGuide} from './lib/lityfied-watch-guide.mjs'; console.log(JSON.stringify(buildGuide()))"],cwd=repo)
   self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(body);return
  self.path={'/watch':'/universe/tv.html','/watch/kids':'/universe/glowville-lanterns.html'}.get(path,self.path)
  super().do_GET()
 def end_headers(self):
  if self.path!='/':self.send_header('Content-Security-Policy',apex['headers']['content-security-policy'])
  super().end_headers()
 def log_message(self,*args):pass
http=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=http.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{http.server_address[1]}'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for route in ['/','/watch']:
  for width,height in [(390,844),(1440,900)]:
   c=b.new_context(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,reduced_motion='reduce')
   page=c.new_page();errors=[];outside=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:outside.append(r.url) if not r.url.startswith(origin) else None)
   page.goto(origin+route,wait_until='domcontentloaded');expect(page.locator('body')).to_have_class(re.compile('watch-app-ready'))
   expect(page.locator('.wah-slide')).to_have_count(4 if route=='/' else 3);expect(page.locator('#space-visuals')).to_be_visible()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   art=page.locator('.wah-art').first.bounding_box();scrub=page.locator('.wah-scrub').bounding_box();copy=page.locator('.wah-copy').first.bounding_box();shelf=page.locator('#space-visuals').bounding_box()
   print('geometry',route,width,art,scrub,copy,shelf,flush=True)
   if width<500:
    assert abs(art['width']/art['height']-2.35)<.08,(art,scrub)
    assert scrub['y']>=art['y']+art['height'] and copy['y']>=scrub['y']+scrub['height']-2,(art,scrub,copy)
    assert shelf['y']<height
    expect(page.locator('.watch-app-bottom')).to_be_visible()
    poster=page.locator('.wr-cover').first.bounding_box(); assert 2.3<=page.locator('.wr-rail').first.bounding_box()['width']/poster['width']<=2.8
   # actual browser initial image, thumbnail and title ordering
   if os.getenv('WATCH_PREMIER_SHOTS'):
    page.screenshot(path=f"{os.getenv('WATCH_PREMIER_SHOTS')}/{'root' if route=='/' else 'watch'}-{width}.png")
   click=lambda x:x.tap() if width<500 else x.click()
   click(page.locator('.wah-scrub .wah-nav').last);expect(page.locator('.wah-thumb[aria-pressed=true]')).to_have_attribute('aria-pressed','true')
   click(page.locator('.wah-thumb').first);expect(page.locator('.wah-thumb').first).to_have_attribute('aria-pressed','true')
   assert page.locator('#space-visuals').bounding_box()['y']<page.locator('.wr-destinations').bounding_box()['y']
   expect(page.locator('#watch-app-rail a[href="/commercial-studio.html"]')).to_have_attribute('href','/commercial-studio.html')
   expect(page.locator('#watch-app-rail a[href="/partners"]')).to_have_attribute('href','/partners')
   expect(page.locator('.wr-destination-card')).to_have_count(1);expect(page.get_by_role('link',name='Explore Games')).to_have_attribute('href','/arcade')
   page.locator('#watch-app-live').scroll_into_view_if_needed();expect(page.locator('#watch-app-live .watch-live-card')).to_have_count(1,timeout=15000)
   expect(page.locator('#watch-app-live .watch-live-badge')).to_contain_text('ON NOW · UTC' if route=='/' else 'UTC SCHEDULED')
   click(page.locator('#watch-app-shell .watch-app-search'));page.fill('#watch-app-query','Moon')
   expect(page.locator('.watch-app-matches li')).to_have_count(1);click(page.get_by_role('button',name='Search library'));expect(page.locator('#screening-cards article:visible')).to_have_count(1)
   click(page.locator('.watch-app-bottom').get_by_role('link',name='My List') if width<500 else page.locator('#watch-app-shell .watch-app-header-list'));expect(page.locator('#watchlist-app')).to_be_visible()
   assert page.evaluate('!localStorage.length&&!sessionStorage.length&&!document.cookie')
   assert not errors,errors;assert not outside,outside
   print('PASS',route,width,'clean hero, real scrubber, actual search/watchlist, UTC source guide, enterprise and product links, no passive external media',flush=True)
   c.close()
 b.close()
http.shutdown()
