"""Actual built Watch route integration. Start the isolated Next app first."""
import json,os,time
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
base=os.environ.get('LITYFIED_WATCH_APP_LOCAL','http://127.0.0.1:4261').rstrip('/')
assert urlsplit(base).hostname in ('127.0.0.1','localhost')
screens=os.environ.get('WATCH_APP_SCREENSHOTS')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
 for mobile in [False,True]:
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile)
  page=c.new_page();errs=[];outside=[];requests=[]
  page.add_init_script("window.qaViolations=[];document.addEventListener('securitypolicyviolation',e=>window.qaViolations.push(e.violatedDirective+': '+e.blockedURI))")
  page.on('pageerror',lambda e:errs.append(str(e)));page.on('request',lambda r:requests.append((r.method,r.url)))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') or r.request.url.startswith('blob:') else (outside.append(r.request.url),r.abort()))
  resp=page.goto(base+'/watch',wait_until='domcontentloaded');assert resp.status==200
  expect(page.locator('body')).to_have_class(__import__('re').compile('watch-app-ready'))
  expect(page.locator('#watch-app-shell')).to_be_visible()
  expect(page.locator('#watch-app-hero .wah-slide')).to_have_count(3)
  page.locator('#watch-app-live').scroll_into_view_if_needed()
  expect(page.locator('#watch-app-live .watch-live-card')).to_have_count(6,timeout=15000)
  assert page.locator(".watch-live-channel").all_inner_texts()==["Lityfied Space Visuals","Mind & Body Interviews","Science & Intelligence","Culture & Innovation","Cosmos & Physical World","Life & Materials"]
  assert page.locator(".watch-live-card-link").evaluate_all("(links)=>links.map(a=>a.getAttribute('href'))")==["/watch/live?channel=space","/watch/live?channel=interviews","/watch/live?channel=intelligence","/watch/live?channel=culture","/watch/live?channel=cosmos","/watch/live?channel=life"]
  assert all(p.startswith("/universe/") for p in page.locator(".watch-live-art img").evaluate_all("(imgs)=>imgs.map(i=>i.getAttribute('src'))"))
  page.evaluate('window.scrollTo(0,0)')
  assert page.locator('#watch-app-live').evaluate("(e)=>e.parentElement.id")=='watch-app-live-anchor'
  expect(page.locator('header.top')).to_be_hidden()
  expect(page.locator('body > footer')).to_be_hidden()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert page.locator('#watch-app-library-details').evaluate('(e)=>e.open') is False
  # No automatic playback, advertising or tracking before a user request.
  assert page.evaluate("[...document.querySelectorAll('video,audio')].every(v=>v.paused)")
  assert page.evaluate('localStorage.length===0 && sessionStorage.length===0 && document.cookie===""')
  # The live rail reads only the same-origin guide; posters do not load media.
  assert not [u for m,u in requests if m!='GET' or ('.mp4' in u or '.m3u8' in u)]
  if screens:page.screenshot(path=screens+('/mobile.png' if mobile else '/desktop.png'),full_page=False)
  if mobile:expect(page.locator('.watch-app-bottom')).to_be_visible()
  else:expect(page.locator('.watch-app-rail')).to_be_visible()
  # The original working catalog remains intact and search uses it directly.
  page.locator('#watch-app-shell button').filter(has_text='Search').first.click()
  expect(page.locator('#watch-app-query')).to_be_visible()
  page.locator('#watch-app-query').fill('Moon')
  page.get_by_role('button',name='Search library').click()
  expect(page.locator('#screening-cards article:visible')).to_have_count(1)
  page.locator('#library-clear').click()
  expect(page.locator('#screening-cards article:visible')).to_have_count(3)
  page.locator('#watch-app-library-details summary').click()
  # Native player requests only a reviewed NASA URI. Block it deliberately to prove fail-closed locally.
  # Exact real-source decoding is tested separately by watch-full-length-browser.py with reviewed bytes.
  moon='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014320/MoonCosmicCycles_NoAudioH264.webm'
  mp4=moon.replace('.webm','.mp4');page.route(moon,lambda r:r.abort());page.route(mp4,lambda r:r.abort());page.evaluate("window.qaVideo=document.querySelector('#lityfied-tv-player')")
  trigger=page.locator('#watch-app-rails button[data-watch-app-play=cosmic-cycles-moon]').first
  trigger.click();dialog=page.locator('#watch-app-theater');expect(dialog).to_be_visible()
  assert page.evaluate("window.qaVideo===document.querySelector('#lityfied-tv-player')")
  expect(page.locator('#lityfied-tv-status')).to_contain_text('temporarily unavailable',timeout=20000)
  assert {u for _,u in requests if u.startswith('https://assets.science.nasa.gov/')}=={moon,mp4},requests
  assert page.locator('#lityfied-tv-player').get_attribute('src') is None
  expect(page.locator('#lityfied-tv-retry')).to_be_visible()
  page.keyboard.press('Escape');expect(dialog).to_be_hidden()
  assert page.evaluate("window.qaVideo.paused && document.querySelector('#watch-app-device').contains(window.qaVideo)")
  expect(trigger).to_be_focused()
  # Watchlist is session-only by default; a user may explicitly enable its one existing local key.
  key='lityfied.watchlist.v1';page.get_by_role('button',name='Add Cosmic Cycles 4: The Moon to watchlist').click()
  assert page.evaluate("(k)=>localStorage.getItem(k)===null",key)
  remember=page.locator('#watchlist-remember');remember.check();assert page.evaluate("(k)=>JSON.parse(localStorage.getItem(k)).ids.includes('cosmic-cycles-moon')",key)
  page.reload();expect(page.locator('#watchlist-saved')).to_contain_text('Cosmic Cycles 4: The Moon');page.locator('#watchlist-remember').uncheck()
  assert page.evaluate("(k)=>localStorage.getItem(k)===null",key)
  assert not outside,outside
  assert not errs,errs
  assert not page.evaluate('window.qaViolations'),page.evaluate('window.qaViolations')
  print('PASS integrated actual Watch', 'mobile' if mobile else 'desktop','app shell, 3 HD titles, six exact curated EPG channels, native source failure/recovery and consented local watchlist, no tracking/CSP violation',flush=True)
  c.close()
 # Actual built route retirement, brand exception, and unavailable Shorts/party.
 c=b.new_context();page=c.new_page()
 for path in ['/universe/watch-borrowed-door.html','/universe/watch-programming-teaser.html','/universe/watch-vespera-seventh-window.html','/universe/watch-programming-episode-one.html','/universe/the-borrowed-door.mp4','/universe/hls/borrowed-door/master.m3u8','/universe/friday-lore/vespera-and-the-seventh-window/short.mp4','/universe/studio-front/programming-teaser-inline.mp4']:
  resp=page.request.head(base+path);assert resp.status==410,(path,resp.status);assert resp.headers.get('cache-control')=='no-store' and 'noindex' in resp.headers.get('x-robots-tag',''),path
 for path in ['/universe/watch-studio-ident.html','/universe/lityfied-studio-ident.mp4']:
  resp=page.request.head(base+path);assert resp.status==200,(path,resp.status)
 resp=page.goto(base+'/watch/shorts');assert resp.status==200;assert page.locator('video').count()==0;assert 'withheld' in page.locator('body').inner_text().lower() or 'not available' in page.locator('body').inner_text().lower()
 resp=page.goto(base+'/watch/party');assert resp.status==200;assert page.locator('video').count()==0 or not page.locator('video[src]').count();assert 'unavailable' in page.locator('body').inner_text().lower() or 'not available' in page.locator('body').inner_text().lower()
 expect(page.locator('#create')).to_be_disabled();expect(page.locator('#join')).to_be_disabled()
 print('PASS actual built public withdrawal 410/no-store/noindex, brand ident exception and unavailable Shorts/party',flush=True)
 c.close();b.close()
