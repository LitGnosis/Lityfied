#!/usr/bin/env python3
"""Real desktop/mobile browser project packet workflow; local fixture only."""
import json, os, tempfile, urllib.parse
from pathlib import Path
from playwright.sync_api import sync_playwright

base=os.environ.get('LITYFIED_SMOKE_URL','http://127.0.0.1:4953')
host=urllib.parse.urlsplit(base).netloc
assert urllib.parse.urlsplit(base).hostname in ('127.0.0.1','localhost'), 'Use isolated local site (no network mutations)'
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 for width in (390,1440):
  context=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True)
  requests=[];errors=[]
  def intercept(route):
   request=route.request
   requests.append((request.method,request.url))
   if request.method not in ('GET','HEAD') or urllib.parse.urlsplit(request.url).netloc!=host: route.abort()
   else: route.continue_()
  context.route('**/*',intercept)
  page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
  response=page.goto(base+'/commercial-studio.html?service=book&intent=quote#brief-builder',wait_until='networkidle')
  assert response.status==200
  page.locator('#brief-project').fill('Example Publisher')
  page.locator('#brief-audience').fill('Launch — Spanish and English readers')
  page.locator('#project-packet summary').click()
  page.locator('#packet-use-brief').click()
  assert page.locator('#packet-project').input_value()=='Example Publisher'
  assert 'book trailer' in page.locator('#packet-source').input_value().lower()
  page.locator('#packet-languages input[value="EN"]').check()
  page.locator('#packet-languages input[value="ES"]').check()
  page.locator('#packet-state-scope').select_option('feedback_needed')
  page.locator('#packet-date-scope').fill('2027-02-01')
  page.locator('#packet-note-deliverables').fill('30-second trailer and caption file')
  page.locator('#packet-note-revisions').fill('Keep the landscape framing')
  before=len(requests)
  with page.expect_download() as event:page.locator('#packet-download').click()
  exported=event.value
  assert exported.suggested_filename=='lityfied-project-kickoff.json'
  path=Path(tmp)/f'packet-{width}.json';exported.save_as(path)
  data=json.loads(path.read_text())
  assert data['schema']=='lityfied-commercial-kickoff/v1' and data['reviewOnly']
  assert data['languages']==['EN','ES'] and data['milestones'][0]=={'id':'scope','state':'feedback_needed','date':'2027-02-01'}
  assert data['notes']['deliverables']=='30-second trailer and caption file'
  with page.expect_download() as event:page.locator('#packet-summary').click()
  summary=Path(event.value.path()).read_text()
  assert 'not submitted, booked, contracted, approved or paid' in summary and 'Keep the landscape framing' in summary
  bad=Path(tmp)/'invalid.json';bad.write_text('{"schema":"invalid","paid":true}')
  page.locator('#packet-file').set_input_files(bad)
  page.locator('#packet-feedback').get_by_text('Current draft retained',exact=False).wait_for()
  assert page.locator('#packet-project').input_value()=='Example Publisher'
  page.locator('#packet-clear').click()
  assert page.locator('#packet-project').input_value()==''
  assert not page.locator('#packet-languages input[value="EN"]').is_checked()
  page.locator('#packet-file').set_input_files(path)
  page.locator('#packet-feedback').get_by_text('Local project file opened',exact=False).wait_for()
  assert page.locator('#packet-project').input_value()=='Example Publisher'
  assert page.locator('#packet-languages input[value="ES"]').is_checked()
  assert page.locator('#packet-note-revisions').input_value()=='Keep the landscape framing'
  assert page.locator('#packet-state-scope').input_value()=='feedback_needed'
  assert len(requests)==before, requests[before:]
  assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  assert not errors,errors
  context.close()
  print(f'PASS {width}px Chromium: actual current-brief import, local milestones, JSON/TXT exports, invalid file rejected, reopen and clear; no browser storage, submission or external fetch.')
 browser.close()
