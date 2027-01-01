"""Verify the exact new public apex entry and preservation of the studio landing."""
import os,re
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
base=os.environ.get('LITYFIED_WATCH_APP_LOCAL','http://127.0.0.1:4261').rstrip('/')
assert urlsplit(base).hostname in ('127.0.0.1','localhost')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
 for width,height in [(390,844),(1440,900)]:
  c=b.new_context(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,reduced_motion='reduce')
  q=c.new_page(); errors=[];outside=[]
  q.add_init_script("window.qaViolations=[];document.addEventListener('securitypolicyviolation',e=>window.qaViolations.push(e.violatedDirective+': '+e.blockedURI))")
  q.on('pageerror',lambda e:errors.append(str(e)))
  q.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') or r.request.url.startswith('blob:') else (outside.append(r.request.url),r.abort()))
  resp=q.goto(base+'/',wait_until='domcontentloaded'); assert resp.status==200 and q.url==base+'/'
  assert resp.headers['x-lityfied-release']=='lityfied-streaming-polish-20261224'
  expect(q.locator('body')).to_have_class(re.compile('streaming-frontdoor.*watch-app-ready'))
  expect(q.locator('#watch-app-hero .wah-slide')).to_have_count(4)
  expect(q.locator('#watch-app-hero .wah-slide a[data-watch-app-play]')).to_have_count(3)
  expect(q.locator('.wah-brand-slide a.wah-play')).to_have_attribute('href','#watch-app-rails')
  assert q.locator('.wah-brand-slide a[data-watch-app-play]').count()==0
  gateways=q.get_by_role('navigation',name='Choose your experience');expect(gateways).to_be_visible()
  assert gateways.locator('a').evaluate_all('(links)=>links.map(a=>a.getAttribute("href"))')==['#watch-app-rails','/play','/creator-lab/landing.html','/watch/wisdom']
  for href in ['/play','/creator-lab/landing.html','/watch/wisdom','/invest']:
   assert c.request.get(base+href).ok,href
  card=q.locator('.wah-brand-slide').bounding_box();button=q.locator('.wah-brand-slide a.wah-play').bounding_box();assert button["y"]+button["height"]<=card["y"]+card["height"]+1,(card,button)
  expect(q.locator('.wr-destination-card')).to_have_count(1)
  expect(q.locator('.wr-production-promo')).to_be_visible()
  expect(q.locator('.wr-production-ad')).to_have_count(1)
  expect(q.locator('.wr-production-ad')).to_have_attribute('src','/universe/assets/faceless/promo.mp4')
  expect(q.locator('.wr-production-details')).to_have_attribute('href','/commercial-studio.html#faceless-examples')
  expect(q.get_by_role('button',name='Turn commercial sound on')).to_be_visible()
  assert q.locator('.wr-production-sample').count()==0
  expect(q.locator('.wr-production-contact')).to_have_attribute('href',re.compile('^mailto:contact@lityfied.com\\?'))
  expect(q.locator('.wr-games-all[href="/arcade"]')).to_have_count(1)
  expect(q.locator('.wr-game-card')).to_have_count(5)
  assert q.locator('.wr-arcade-promo').count()==0
  expect(q.locator('#space-visuals .wr-row-title')).to_have_text('Space Visuals')
  expect(q.locator('#space-visuals .wr-row-subtitle')).to_contain_text('NASA · 1080p')
  assert q.locator('.wah-brand-slide').count()==1
  expect(q.locator('.wah-slide').nth(1).locator('.wah-kind')).to_have_text('SPACE VISUALS · NASA SVS')
  assert q.locator('#space-visuals').bounding_box()['y'] < q.locator('.wr-destinations').bounding_box()['y']
  assert q.locator('.wr-production-promo').bounding_box()['y'] < q.locator('#space-visuals').bounding_box()['y'] < gateways.bounding_box()['y']
  expect(q.locator('#watch-app-rail a[href="/commercial-studio.html"]')).to_have_attribute('href','/commercial-studio.html')
  expect(q.locator('#watch-app-rail a[href="/partners"]')).to_have_attribute('href','/partners')
  assert q.locator('.wr-frontdoor-promo,.wr-business').count()==0
  expect(q.locator('#watch-app-rails .wr-poster-link').first).to_be_visible()
  assert q.locator('link[rel="canonical"]').get_attribute('href')=='https://lityfied.com/'
  assert q.locator('script#studio-identity').count()==1
  assert q.locator('link[rel="alternate"][hreflang]').count()==11
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert q.evaluate("[...document.querySelectorAll('video,audio')].every(v=>v.paused)")
  assert q.evaluate('!localStorage.length && !sessionStorage.length && !document.cookie')
  if width<500:
   menu=q.get_by_role('button',name='Expand navigation')
   expect(q.locator('.watch-app-bottom')).to_be_visible()
   menu.click()
   rail=q.get_by_role('navigation',name='Watch navigation',exact=True)
   expect(rail).to_be_visible()
   assert rail.get_by_role('link',name='Studio & enterprise').get_attribute('href')=='/studio-home'
   assert rail.get_by_role('link',name='Business & partners').get_attribute('href')=='/partners'
   q.keyboard.press('Escape')
   assert not rail.is_visible()
   assert q.locator('#watch-app-rails .wr-row-title').first.bounding_box()['y']<height
  if os.getenv('WATCH_HOME_SCREENSHOTS'):
   q.screenshot(path=os.getenv('WATCH_HOME_SCREENSHOTS')+('/mobile.png' if width<500 else '/desktop.png'))
  q.locator('.wah-brand-slide a.wah-play').click()
  assert q.url.endswith('#watch-app-rails')
  expect(q.locator('#watch-app-rails')).to_be_visible()
  assert q.evaluate("[...document.querySelectorAll('video,audio')].every(v=>v.paused)")
  q.locator('#watch-app-live').scroll_into_view_if_needed()
  expect(q.locator('#watch-app-live .watch-live-card')).to_have_count(6,timeout=15000)
  assert q.locator(".watch-live-channel").all_inner_texts()==["Lityfied Space Visuals","Mind & Body Interviews","Science & Intelligence","Culture & Innovation","Cosmos & Physical World","Life & Materials"]
  assert q.locator(".watch-live-card-link").evaluate_all("(links)=>links.map(a=>a.getAttribute('href'))")==["/watch/live?channel=space","/watch/live?channel=interviews","/watch/live?channel=intelligence","/watch/live?channel=culture","/watch/live?channel=cosmos","/watch/live?channel=life"]
  assert all(p.startswith("/universe/") for p in q.locator(".watch-live-art img").evaluate_all("(imgs)=>imgs.map(i=>i.getAttribute('src'))"))
  expect(q.locator('#watch-app-live .watch-live-badge')).to_have_text(['● ON NOW · UTC']*6)
  (q.locator('.watch-app-bottom').get_by_role('link',name='My List') if width<500 else q.locator('.watch-app-header-list')).click()
  expect(q.locator('#watchlist-app')).to_be_visible()
  q.locator('#watch-app-shell .watch-app-search').click()
  q.locator('#watch-app-query').fill('Moon')
  q.get_by_role('button',name='Search library').click()
  expect(q.locator('#screening-cards article:visible')).to_have_count(1)
  q.locator('#library-clear').click()
  assert not outside,outside
  # A real poster opens the existing shared theater and requests only its reviewed source.
  moon=q.locator('.wr-poster-link[data-watch-app-play="cosmic-cycles-moon"]').first
  moon.click();dialog=q.locator('#watch-app-theater');expect(dialog).to_be_visible()
  expect(q.locator('#lityfied-tv-status')).to_contain_text('temporarily unavailable',timeout=20000)
  moon='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014320/MoonCosmicCycles_NoAudioH264.webm';assert set(outside)=={moon,moon.replace('.webm','.mp4')},outside
  q.keyboard.press('Escape');expect(dialog).to_be_hidden()
  assert not errors,errors
  assert not q.evaluate('window.qaViolations'),q.evaluate('window.qaViolations')
  print('PASS actual apex native app',width,'featured cards, menu, studio link, watchlist, search, metadata, no passive external calls')
  c.close()
 # The single owner-requested home ad autoplays muted, only in viewport.
 # Reduced-motion contexts above intentionally keep every video paused.
 for width,height in [(390,844),(1440,900)]:
  c=b.new_context(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,reduced_motion='no-preference')
  q=c.new_page();outside=[]
  q.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') or r.request.url.startswith('blob:') else (outside.append(r.request.url),r.abort()))
  q.goto(base+'/',wait_until='domcontentloaded')
  ad=q.locator('#faceless-home-ad');expect(ad).to_be_visible();ad.scroll_into_view_if_needed()
  q.wait_for_function("()=>{const v=document.querySelector('#faceless-home-ad');return v.currentTime>0.3 && v.readyState>=2 && v.videoWidth===1280 && v.muted && !v.paused}",timeout=20000)
  assert ad.evaluate("v=>Math.abs(v.duration-50.958333)<0.1")
  q.get_by_role('button',name='Turn commercial sound on').click()
  q.wait_for_function("()=>!document.querySelector('#faceless-home-ad').muted")
  expect(q.get_by_role('button',name='Mute commercial sound')).to_be_visible()
  q.locator('.wr-home-footer').scroll_into_view_if_needed()
  q.wait_for_function("()=>document.querySelector('#faceless-home-ad').paused")
  assert not outside,outside
  print('PASS single native homepage ad: muted in-view playback, sound gesture, offscreen pause',width,flush=True)
  c.close()
 c=b.new_context();q=c.new_page()
 for path in ['/studio-home','/es','/pt','/fr','/hi','/ar','/ja','/de','/ko','/id']:
  r=q.request.get(base+path)
  assert r.status==200,(path,r.status)
  assert 'Lityfied Studio' in r.text(),path
 r=q.request.get(base+'/?reader=gnosis',max_redirects=0);assert r.status==302 and r.headers['location']=='/books?reader=gnosis#reader-bonus'
 print('PASS original corporate entry and nine locale routes preserved; reader deep link unchanged')
 b.close()
