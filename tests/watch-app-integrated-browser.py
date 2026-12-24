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
  expect(page.locator('#watch-app-hero .wah-slide')).to_have_count(4)
  page.locator('#watch-app-live').scroll_into_view_if_needed()
  expect(page.locator('#watch-app-live .watch-live-card')).to_have_count(3,timeout=15000)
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
  page.locator('#watch-app-query').fill('Vespera')
  page.get_by_role('button',name='Search library').click()
  expect(page.locator('#screening-cards article:visible')).to_have_count(1)
  page.locator('#library-clear').click()
  expect(page.locator('#screening-cards article:visible')).to_have_count(13)
  page.locator('#watch-app-library-details summary').click()
  # Native poster button opens actual existing HLS player in top layer.
  page.evaluate("window.qaVideo=document.querySelector('#lityfied-tv-player')")
  trigger=page.locator('#watch-app-rails button[data-watch-app-play=borrowed-door]').first
  trigger.click()
  dialog=page.locator('#watch-app-theater')
  expect(dialog).to_be_visible()
  assert page.evaluate("window.qaVideo===document.querySelector('#lityfied-tv-player')")
  page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.readyState>=2&&v.videoHeight>0&&v.currentTime>.1}",timeout=25000)
  quality=page.locator('#lityfied-tv-quality');expect(quality).to_be_enabled(timeout=15000)
  quality.select_option(label='240p · data saver')
  page.wait_for_function("()=>document.querySelector('#lityfied-tv-player').videoHeight===240",timeout=20000)
  if screens:page.screenshot(path=screens+('/mobile-theater.png' if mobile else '/desktop-theater.png'),full_page=False)
  page.keyboard.press('Escape');expect(dialog).to_be_hidden()
  assert page.evaluate("window.qaVideo.paused && document.querySelector('#watch-app-device').contains(window.qaVideo)")
  expect(trigger).to_be_focused()
  # Opt-in existing saved progress becomes a real card, no extra key.
  panel=page.locator('#watch-app-continue');panel.evaluate('(e)=>e.open=true')
  key='lityfied.screening-progress.v1'
  page.locator('[data-remember]').check()
  page.evaluate("(k)=>localStorage.setItem(k,JSON.stringify({enabled:true,positions:{'borrowed-door':{second:12,updatedAt:Date.now()}}}))",key)
  page.reload();expect(page.locator('.watch-app-progress-bar')).to_be_visible()
  assert page.locator('.watch-app-progress-bar').evaluate('e=>e.value')==35
  assert page.locator('.watch-app-progress-art').evaluate('e=>e.naturalWidth')>0
  page.locator('[data-remember]').uncheck()
  assert page.evaluate("(k)=>localStorage.getItem(k)===null",key)
  assert not outside,outside
  assert not errs,errs
  assert not page.evaluate('window.qaViolations'),page.evaluate('window.qaViolations')
  print('PASS integrated actual Watch', 'mobile' if mobile else 'desktop','app shell, 4 hero titles, real 3-channel EPG, 13-title search, native HLS theater and consented continue card, no tracking or CSP violation',flush=True)
  c.close()
 # Direct title pages retain all first-party playback and consent with strict headers.
 c=b.new_context();page=c.new_page()
 for slug in ['borrowed-door','studio-ident','programming-teaser','programming-episode-one','vespera-seventh-window']:
  response=page.goto(base+'/universe/watch-'+slug+'.html',wait_until='domcontentloaded')
  assert response.status==200 and "connect-src 'none'" in response.headers.get('content-security-policy','')
  assert "camera=()" in response.headers.get('permissions-policy','')
  expect(page.locator('video').first).to_be_visible()
  page.locator('video').first.evaluate("v=>{v.preload='metadata';v.load()}")
  page.wait_for_function("()=>document.querySelector('video').readyState>=1",timeout=15000)
  assert page.locator('video').first.evaluate("(v)=>v.duration>0")
 print('PASS five watch detail pages strict CSP with real first-party media metadata',flush=True)
 c.close();b.close()
