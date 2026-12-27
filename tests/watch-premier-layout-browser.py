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
    slide=page.locator('.wah-slide').first.bounding_box();track=page.locator('.wah-track').bounding_box()
    assert 1.45<art['width']/art['height']<1.7,(art,scrub)
    assert abs(art['width']-copy['width'])<2 and abs(art['height']-copy['height'])<2 and abs(art['y']-copy['y'])<2,(art,copy)
    assert 18<track['width']-slide['width']<28,(track,slide)
    assert scrub['y']>=art['y']+art['height'] and shelf['y']<height
    hero=page.locator('.wah-slide').first
    play=hero.locator('.wah-play');button=play.bounding_box()
    assert button['width']==52 and button['height']==52,(button,art)
    assert art['x']<button['x']<art['x']+art['width']-button['width'] and art['y']<button['y']<art['y']+art['height']-button['height']
    expect(play).to_have_css('background-color','rgb(245, 158, 11)')
    expect(hero.locator('.wah-description')).to_be_visible()
    expect(hero.locator('.wah-description')).to_have_css('clip-path','none')
    expect(hero.locator('.wah-kind')).to_be_visible()
    expect(hero.locator('.wah-details')).to_be_visible()
    expect(page.locator('.watch-app-bottom')).to_be_visible()
    poster=page.locator('.wr-cover').first.bounding_box(); assert 3.0<=page.locator('.wr-rail').first.bounding_box()['width']/poster['width']<=3.4
   footer=page.get_by_role('contentinfo',name='Lityfied information')
   expect(footer).to_be_visible()
   assert page.locator('main > :last-child').evaluate("e=>e.classList.contains('wr-home-footer')")
   groups=footer.locator('.wr-footer-group');expect(groups).to_have_count(2)
   a,bound=groups.nth(0).bounding_box(),groups.nth(1).bounding_box()
   assert abs(a['y']-bound['y'])<2 and bound['x']>a['x']+a['width'],(a,bound)
   for label,href in [('Studio','/studio-home'),('Partners','/partners'),('Support','/support'),('Privacy','/policies#privacy'),('Terms','/policies#terms')]:expect(footer.get_by_role('link',name=label,exact=True)).to_have_attribute('href',href)
   # actual browser initial image, thumbnail and title ordering
   if os.getenv('WATCH_PREMIER_SHOTS'):
    page.screenshot(path=f"{os.getenv('WATCH_PREMIER_SHOTS')}/{'root' if route=='/' else 'watch'}-{width}.png")
   click=lambda x:x.tap() if width<500 else x.click()
   click(page.locator('.wah-scrub .wah-nav').last);expect(page.locator('.wah-thumb[aria-pressed=true]')).to_have_attribute('aria-pressed','true')
   click(page.locator('.wah-thumb').first);expect(page.locator('.wah-thumb').first).to_have_attribute('aria-pressed','true')
   assert page.locator('#space-visuals').bounding_box()['y']<page.locator('.wr-destinations').bounding_box()['y']
   expect(page.locator('#watch-app-rail a[href="/commercial-studio.html"]')).to_have_attribute('href','/commercial-studio.html')
   expect(page.locator('#watch-app-rail a[href="/partners"]')).to_have_attribute('href','/partners')
   expect(page.locator('.wr-destination-card')).to_have_count(1)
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
   page.locator('#watch-app-live').scroll_into_view_if_needed();expect(page.locator('#watch-app-live .watch-live-card')).to_have_count(6,timeout=15000)
   assert page.locator(".watch-live-channel").all_inner_texts()==["Lityfied Space Visuals","Mind & Body Interviews","Science & Intelligence","Culture & Innovation","Cosmos & Physical World","Life & Materials"]
   assert page.locator(".watch-live-card-link").evaluate_all("(links)=>links.map(a=>a.getAttribute('href'))")==["/watch/live?channel=space","/watch/live?channel=interviews","/watch/live?channel=intelligence","/watch/live?channel=culture","/watch/live?channel=cosmos","/watch/live?channel=life"]
   assert all(p.startswith("/universe/") for p in page.locator(".watch-live-art img").evaluate_all("(imgs)=>imgs.map(i=>i.getAttribute('src'))"))
   expect(page.locator('#watch-app-live .watch-live-badge')).to_have_text(['● ON NOW · UTC' if route=='/' else 'UTC SCHEDULED']*6)
   click(page.locator('#watch-app-shell .watch-app-search'));page.fill('#watch-app-query','Moon')
   expect(page.locator('.watch-app-matches li')).to_have_count(1);click(page.get_by_role('button',name='Search library'));expect(page.locator('#screening-cards article:visible')).to_have_count(1)
   top=page.get_by_role('navigation',name='Watch app',exact=True)
   header_list=top.get_by_role('link',name='My List',exact=True)
   click(header_list);expect(page.locator('#watchlist-app')).to_be_visible()
   if width<500:
    menu=top.get_by_role('button',name='Expand navigation');search=top.get_by_role('button',name='Search',exact=True);me=top.get_by_role('button',name='Me',exact=True)
    for control in (menu,search,header_list,me):
     expect(control).to_be_visible();rect=control.bounding_box();assert rect['width']>=44 and rect['height']>=44,(control,rect)
     assert 0<=rect['x'] and rect['x']+rect['width']<=width,(control,rect)
    assert search.bounding_box()['x']<header_list.bounding_box()['x']<me.bounding_box()['x']
    expect(page).to_have_url(origin+route+'#watchlist-app')
    expect(page.locator('#watchlist-app')).to_be_in_viewport()
    header_list.focus();page.keyboard.press('Enter');expect(page.locator('#watchlist-app')).to_be_focused()
    click(me);expect(page.get_by_role('dialog')).to_be_visible();expect(page.get_by_role('dialog')).to_contain_text('no account or cloud history')
    page.keyboard.press('Escape');expect(me).to_be_focused();expect(page.get_by_role('dialog')).to_be_hidden()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   assert page.evaluate('!localStorage.length&&!sessionStorage.length&&!document.cookie')
   assert not errors,errors;assert not outside,outside
   print('PASS',route,width,'clean hero, real scrubber, actual search/watchlist, UTC source guide, enterprise and product links, no passive external media',flush=True)
   c.close()
 b.close()
http.shutdown()
