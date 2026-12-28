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
   page=c.new_page();errors=[];outside=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) or r.request.url.startswith('blob:') else (outside.append(r.request.url),r.abort()))
   page.goto(origin+route,wait_until='domcontentloaded');expect(page.locator('body')).to_have_class(re.compile('watch-app-ready'))
   assert abs(page.locator('.watch-app-top').bounding_box()['height']-56)<2
   assert page.locator('body').evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(7, 9, 15)'
   if width<500:
    expect(page.locator('.watch-app-bottom').get_by_role('link',name='My List')).to_be_visible();page.get_by_role('button',name='Expand navigation').tap()
   assert page.locator('#watch-app-rail').get_by_role('link',name='Codex').get_attribute('href')=='/codex'
   assert page.locator('#watch-app-rail').get_by_role('link',name='Privacy & terms').get_attribute('href')=='/policies'
   if width<500:
    page.get_by_role('button',name='Collapse navigation').tap()
    bottom=page.locator('.watch-app-bottom')
    page.wait_for_function("()=>{const e=document.querySelector('.watch-app-bottom a[aria-label=Browse]');const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}")
    def touch_actual(target):
     hit=target.evaluate("e=>{const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:e.contains(document.elementFromPoint(x,y))}}")
     assert hit['hit'],hit;page.touchscreen.tap(hit['x'],hit['y'])
    for label,section in [('Browse','watch-app-rails'),('My List','watchlist-app'),('Home','watch-app-hero')]:
     target=bottom.get_by_role('link',name=label);touch_actual(target)
     expect(target).to_have_attribute('aria-current','location',timeout=7000)
     expect(page).to_have_url(re.compile('#'+section+'$'),timeout=7000)
     expect(page.locator('#'+section)).to_be_in_viewport(timeout=7000)
    mobile_me=bottom.get_by_role('button',name='Me',exact=True);touch_actual(mobile_me)
    expect(page.locator('#watch-app-drawer')).to_be_visible();page.keyboard.press('Escape');expect(page.locator('#watch-app-drawer')).to_be_hidden();expect(mobile_me).to_be_focused(timeout=5000)
    # The phone layout must also transfer focus when activated by keyboard.
    tab=bottom.get_by_role('link',name='Home');tab.focus();page.keyboard.press('Enter');expect(page.locator('#watch-app-hero')).to_be_focused(timeout=5000)
   assert page.get_by_role('heading',name='Continue Watching').count()==0
   cards=page.locator('.wr-card');expect(cards).to_have_count(3)
   card=cards.first;card.scroll_into_view_if_needed()
   poster=card.locator('.wr-cover');rect=poster.bounding_box();assert abs(rect['width']/rect['height']-2/3)<.025
   assert card.locator('.wr-title').evaluate("e=>getComputedStyle(e).clipPath")=='inset(50%)'
   assert card.locator('.wr-meta').evaluate("e=>getComputedStyle(e).clipPath")=='inset(50%)'
   assert card.locator('.wr-cover-title').evaluate("e=>getComputedStyle(e).opacity")=='0'
   assert page.locator('.wr-empty').count()==0
   assert page.locator('.wr-destination-image').count()==1
   expect(page.locator('.wr-production-promo')).to_be_visible()
   if route=='/':
    expect(page.locator('.wr-production-ad')).to_have_count(1)
    expect(page.locator('.wr-production-ad')).to_have_attribute('src','/universe/assets/faceless/promo.mp4')
    expect(page.get_by_role('button',name='Turn commercial sound on')).to_be_visible()
   else:
    expect(page.locator('.wr-production-ad')).to_have_count(0)
    expect(page.locator('.wr-production-poster')).to_have_attribute('href','/commercial-studio.html#faceless-ad')
   expect(page.locator('.wr-production-details')).to_have_attribute('href','/commercial-studio.html#faceless-examples')
   assert page.locator('.wr-production-sample').count()==0
   expect(page.locator('.wr-production-contact')).to_have_attribute('href',re.compile('^mailto:contact@lityfied.com\\?'))
   expect(page.locator('.wr-games-all[href="/arcade"]')).to_have_count(1)
   expect(page.locator('.wr-game-card')).to_have_count(5)
   assert page.locator('.wr-arcade-promo').count()==0
   expect(page.locator('.wr-game-card')).to_have_count(5)
   expect(page.locator('.wr-mindset-card')).to_have_count(3)
   expect(page.locator('.wr-wisdom-card')).to_have_count(2)
   expect(page.get_by_role('link',name='Watch James Allen: As a Man Thinketh')).to_have_attribute('href','/watch/wisdom#james-allen')
   expect(page.get_by_role('link',name='Watch Helena P. Blavatsky: The Key to Theosophy')).to_have_attribute('href','/watch/wisdom#helena-blavatsky')
   for im in page.locator('.wr-wisdom-art').all():
    bounds=im.bounding_box();assert bounds and abs(bounds['width']-bounds['height'])<2
   expect(page.locator('.wr-physiology-card')).to_have_count(1)
   expect(page.locator('.wr-science-card')).to_have_count(2)
   expect(page.get_by_role('link',name=re.compile('Watch Neuroscientist Miguel Nicolelis'))).to_have_attribute('href','/watch/mindset#miguel-nicolelis')
   expect(page.get_by_role('link',name=re.compile('Watch Yoshua Bengio'))).to_have_attribute('href','/watch/mindset#yoshua-bengio')
   expect(page.get_by_role('link',name=re.compile('Watch Hans Clevers on organoids'))).to_have_attribute('href','/watch/mindset#hans-clevers')
   expect(page.get_by_role('link',name='Watch Donald Hoffman on what reality is · VPRO educational interview')).to_have_attribute('href','/watch/mindset#donald-hoffman')
   expect(page.get_by_role('link',name='Watch John List on changing the rules of economy · VPRO educational interview')).to_have_attribute('href','/watch/mindset#john-list')
   expect(page.get_by_role('link',name='Play Fog Drift: Sector 9')).to_have_attribute('href','/arcade/play/fog-drift')
   expect(page.get_by_role('link',name='Play Signal Runner')).to_have_attribute('href','/universe/signal-runner.html')
   assert page.locator('.wr-production-promo').bounding_box()['y']<page.locator('#space-visuals').bounding_box()['y']
   assert page.locator('.wr-business').count()==0
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   if width>500:
    card.locator('.wr-poster-link').focus();expect(card.locator('.wr-cover-title')).to_have_css('opacity','1')
    page.locator('#watch-app-shell .watch-app-search').focus()
   page.locator('#watch-app-live').scroll_into_view_if_needed();expect(page.locator('.watch-live-card')).to_have_count(6,timeout=15000)
   assert page.locator(".watch-live-channel").all_inner_texts()==["Lityfied Space Visuals","Mind & Body Interviews","Science & Intelligence","Culture & Innovation","Cosmos & Physical World","Life & Materials"]
   assert page.locator(".watch-live-card-link").evaluate_all("(links)=>links.map(a=>a.getAttribute('href'))")==["/watch/live?channel=space","/watch/live?channel=interviews","/watch/live?channel=intelligence","/watch/live?channel=culture","/watch/live?channel=cosmos","/watch/live?channel=life"]
   assert all(p.startswith("/universe/") for p in page.locator(".watch-live-art img").evaluate_all("(imgs)=>imgs.map(i=>i.getAttribute('src'))"))
   for art in page.locator('.watch-live-card .watch-live-art').all():
    live=art.bounding_box();assert abs(live['width']/live['height']-1)<.03
   for title in page.locator('.watch-live-card .watch-live-program').all():
    expect(title).to_be_visible();assert title.inner_text().strip()
   assert not outside,outside
   if os.getenv('VISUAL_FIRST_SHOTS'):page.screenshot(path=f"{os.getenv('VISUAL_FIRST_SHOTS')}/visual-{route.replace('/','_')}-{width}.png")
   # The artwork itself opens the actual theater; title, source and fallback
   # controls remain accessible, not decorative-only cards.
   play=card.locator('.wr-poster-link');expect(play).to_have_attribute('aria-label',re.compile('Cosmic Cycles 1: The Sun'))
   play.click();expect(page.locator('#watch-app-theater')).to_be_visible()
   expect(page.locator('#lityfied-tv-now')).to_contain_text('Cosmic Cycles 1: The Sun')
   expect(page.locator('#lityfied-tv-status')).to_contain_text('temporarily unavailable',timeout=20000)
   sun='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014313/Cosmic_Cycles-The_Sun_Concert_50mbps.webm'
   assert set(outside)=={sun,sun.replace('.webm','.mp4')},outside
   expect(page.locator('#lityfied-tv-direct')).to_have_attribute('href','https://science.nasa.gov/svs/cosmic-cycles-1-the-sun/')
   page.keyboard.press('Escape');expect(page.locator('#watch-app-theater')).to_be_hidden()
   assert not errors,errors
   print('PASS',route,width,'artwork-only 2:3 cover, square live card with visible title, title on keyboard focus, tap opens actual source details, no passive external request',flush=True)
   c.close()
 b.close()
http.shutdown()
