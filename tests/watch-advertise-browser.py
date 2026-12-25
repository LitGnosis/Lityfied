#!/usr/bin/env python3
"""Desktop/mobile adult sponsor inquiry, local file, and no-network card QA."""
import os, urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright
base=os.environ.get('LITYFIED_SMOKE_URL','http://127.0.0.1:4956')
host=urllib.parse.urlsplit(base).netloc
assert urllib.parse.urlsplit(base).hostname in ('127.0.0.1','localhost')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 for width in (390,1440):
  context=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True,reduced_motion='reduce')
  requests=[];errors=[]
  def intercept(route):
   req=route.request;requests.append((req.method,req.url))
   if req.method not in ('GET','HEAD') or urllib.parse.urlsplit(req.url).netloc!=host:route.abort()
   else:route.continue_()
  context.route('**/*',intercept)
  page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
  response=page.goto(base+'/watch/advertise',wait_until='networkidle')
  assert response.status==200
  page.locator('#sponsor-inquiry-fields').wait_for(state='visible')
  for query,selected in [('tier=episode','episode'),('tier=partner','partner'),('tier=bumper','bumper'),('tier=partner&tier=episode','bumper'),('tier=invalid','bumper')]:
   page.goto(base+'/watch/advertise?'+query+'#sponsor-inquiry',wait_until='networkidle')
   page.locator('#sponsor-inquiry-fields').wait_for(state='visible')
   assert page.locator('#sponsor-tier').input_value()==selected
   assert page.locator('#sponsor-download').is_disabled()
  page.goto(base+'/watch/advertise',wait_until='networkidle')
  page.locator('#sponsor-inquiry-fields').wait_for(state='visible')
  assert page.locator('.watch-house-card').count()==3
  assert page.locator('.watch-house-card a').evaluate_all("(items)=>items.map(x=>x.getAttribute('href'))")==['/books','/academy','/commercial-studio.html']
  assert [' '.join(x.split()) for x in page.locator('.rate').all_inner_texts()]==['$150 USD / week','$450 USD / episode','$1,500 USD / month']
  assert page.get_by_text('House offer · Lit Gnosis / Lityfied').count()==3
  page.locator('[data-sponsor-tier="episode"]').click()
  assert page.locator('#sponsor-tier').input_value()=='episode'
  assert page.locator('#sponsor-download').is_disabled()
  before=len(requests)
  page.locator('#sponsor-review').click()
  assert 'Nothing sent' in page.locator('#sponsor-feedback').inner_text()
  page.locator('#sponsor-organization').fill('Example Studio & Team')
  page.locator('#sponsor-placement').select_option('Adult audio proposal (review only)')
  page.locator('#sponsor-audience').fill('Adults interested in independent animation')
  page.locator('#sponsor-dates').fill('Feb 2027 UTC')
  page.locator('#sponsor-acknowledge').check()
  page.locator('#sponsor-review').click()
  email=urllib.parse.urlsplit(page.locator('#sponsor-email').get_attribute('href'))
  fields=urllib.parse.parse_qs(email.query)
  assert email.path=='hello@litgnosis.com' and 'bcc' not in fields and fields['cc']==['litgnosisllc@gmail.com']
  assert 'Example Studio & Team' in fields['body'][0] and '$450 USD / episode starting rate' in fields['body'][0]
  assert 'Nothing has been sent' in page.locator('#sponsor-feedback').inner_text()
  with page.expect_download() as info:page.locator('#sponsor-download').click()
  downloaded=info.value
  assert downloaded.suggested_filename=='lityfied-tv-sponsor-inquiry.txt'
  decoded=Path(downloaded.path()).read_text()
  assert 'Example Studio & Team' in decoded and 'No inventory is reserved' in decoded
  page.locator('#sponsor-creative').fill('😀'*300)
  assert page.locator('#sponsor-download').is_disabled()
  page.locator('#sponsor-review').click()
  assert page.locator('#sponsor-email').is_hidden() and page.locator('#sponsor-download').is_enabled()
  assert 'too long for a reliable email link' in page.locator('#sponsor-feedback').inner_text()
  page.locator('#sponsor-clear').click()
  assert page.locator('#sponsor-organization').input_value()=='' and not page.locator('#sponsor-acknowledge').is_checked()
  assert page.locator('#sponsor-download').is_disabled()
  assert len(requests)==before,requests[before:]
  assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
  assert page.evaluate('document.cookie===""')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  assert not errors,errors
  if os.environ.get('WATCH_ADVERTISE_SCREENSHOTS'):page.screenshot(path=f'/tmp/lityfied-commercial-revenue/watch-advertise-{width}.png',full_page=True)
  context.close()
  print(f'PASS {width}px: select current package, validate local draft, fixed mailto inspection, actual TXT download, long-mail fallback, clear, first-party card labels/links; no storage, submissions or network requests after load.')
 browser.close()
