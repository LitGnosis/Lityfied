"""Actual built Next routes, signed-out only; no external egress, forms or charges."""
import os, urllib.request
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
base=os.environ.get('LITYFIED_SECURITY_LOCAL','http://127.0.0.1:34821').rstrip('/')
assert urlsplit(base).hostname in ('127.0.0.1','localhost'), 'Use isolated Next build only'
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
for route in ('/watch/live','/watch/tv','/watch/shorts','/watch/open-catalog','/watch/advertise'):
 req=urllib.request.Request(base+route,headers={'Host':'lityfied.com'})
 with opener.open(req,timeout=10) as reply:
  assert reply.status==200 and not reply.headers.get('x-robots-tag'),(route,reply.headers.get('x-robots-tag'))
for route in ('/watch/studio','/watch/creators','/watch/kids','/universe/glowville-lanterns.html'):
 with opener.open(base+route,timeout=10) as reply:
  assert reply.status==200
  assert "connect-src 'none'" in reply.headers.get('content-security-policy','')
  assert reply.headers.get('cache-control')=='no-store'
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
 for mobile in (False,True):
  page=browser.new_page(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile,accept_downloads=True)
  violations=[];errs=[];requests=[];outside=[]
  page.add_init_script("window.__violations=[];document.addEventListener('securitypolicyviolation',e=>window.__violations.push(e.violatedDirective+': '+e.blockedURI))")
  page.on('pageerror',lambda e:errs.append(str(e)))
  page.on('console',lambda e:violations.append(e.text) if e.type=='error' and ('Content Security Policy' in e.text or 'violates the following' in e.text) else None)
  page.on('request',lambda r:requests.append(r.url))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else (outside.append(r.request.url),r.abort()))
  def visit(path):
   response=page.goto(base+path,wait_until='domcontentloaded')
   assert response and response.status==200,path
   csp=response.headers.get('content-security-policy','')
   assert csp.startswith("default-src 'none'"),(path,csp)
   assert response.headers.get('referrer-policy')=='no-referrer'
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),path
   return csp
  def clean():
   assert not page.evaluate('window.__violations'),page.evaluate('window.__violations')
   assert not violations,violations
   assert not errs,errs
  watch=visit('/watch')
  library=page.locator('#watch-app-library-details');library.evaluate('(e)=>e.open=true')
  expect(page.locator('#screening-cards article:visible')).to_have_count(13)
  page.locator('#library-search').fill('Vespera')
  expect(page.locator('#screening-cards article:visible')).to_have_count(1)
  page.locator('#library-clear').click()
  expect(page.locator('#screening-cards article:visible')).to_have_count(13)
  page.locator('.resume-discovery').evaluate('(e)=>e.open=true')
  # Pinned existing resume handler really executes, and storage stays opt-in.
  page.locator('#watch-app-device').evaluate('(e)=>e.open=true')
  page.locator('#resume-watch').check()
  assert page.evaluate("JSON.parse(localStorage.getItem('lityfied.screening.resume.v1')).enabled") is True
  page.locator('#clear-watch').click()
  assert not page.evaluate("localStorage.getItem('lityfied.screening.resume.v1')")
  video=page.locator('#lityfied-tv-player')
  video.evaluate('(e)=>{e.muted=true}')
  page.locator('[data-tv-slug=borrowed-door]').click()
  video.evaluate('(e)=>e.play().catch(()=>{})')
  page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.currentTime>0.25&&v.readyState>=2&&v.videoWidth>0}",timeout=20000)
  # HLS allowed through same-origin CSP; decode and actual visible progress proved.
  assert any('/universe/hls/borrowed-door/' in x for x in requests),requests
  video.evaluate('(v)=>v.pause()')
  clean()
  arc=visit('/arcade')
  assert "connect-src 'none'" in arc
  expect(page.locator('#arcade-count')).to_have_text('32 games shown')
  page.locator('button[data-filter=quick]').click()
  expect(page.locator('#arcade-count')).to_have_text('2 games shown')
  page.locator('#arcade-search').fill('boundary')
  expect(page.locator('#arcade-count')).to_have_text('1 game shown')
  card=page.locator('#arcade-boundary-blitz')
  if mobile:card.locator('button[data-arcade-preview]').tap()
  else:card.hover()
  expect(card.locator('button[data-arcade-preview]')).to_have_attribute('aria-pressed','true')
  page.locator('#arcade-boundary-blitz figure img').evaluate('(e)=>e.decode()')
  clean()
  visit('/invest')
  expect(page.locator('.proof-stat')).to_have_count(3)
  assert page.locator('.evaluation-hero img').evaluate('(e)=>e.complete&&e.naturalWidth>0')
  clean()
  visit('/rights')
  expect(page.locator('#review-fields')).to_be_visible()
  page.locator('#review-title').select_option(index=1)
  page.locator('#review-add').click()
  for key in ('media','term','scope'):page.locator('#review-'+key).select_option(index=1)
  page.locator('#review-territory').fill('Synthetic QA')
  page.locator('#review-language').fill('English')
  page.locator('#review-build').click()
  expect(page.locator('#review-result')).to_be_visible()
  assert 'Synthetic QA' in page.locator('#review-preview').input_value()
  with page.expect_download() as dl:page.locator('#review-download').click()
  assert 'Synthetic QA' in Path(dl.value.path()).read_text()
  page.locator('#review-clear').click()
  expect(page.locator('#review-result')).to_be_hidden()
  clean()
  assert not outside,outside
  print('PASS', 'mobile Chromium emulation' if mobile else 'desktop Chromium','CSP enforced; Watch filtering, local opt-in resume, HLS decode, arcade filtering and animated preview, investor evidence, rights draft download and clear; no external requests.',flush=True)
  page.close()
 browser.close()
