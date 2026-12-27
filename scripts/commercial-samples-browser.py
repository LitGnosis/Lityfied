"""Exercise the public faceless intake, static storyboard concepts and local-only brief on real Next."""
import json
import os
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

base=os.environ.get("LITYFIED_SMOKE_URL","http://127.0.0.1:4901")
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 for width in (320,390,1440):
  ctx=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True)
  page=ctx.new_page()
  requests=[]
  page.on('request',lambda req: requests.append((req.method,req.url)))
  response=page.goto(base+'/faceless',wait_until='domcontentloaded')
  assert response.status==200 and urlsplit(page.url).path=='/commercial-studio.html' and urlsplit(page.url).fragment=='faceless-production',page.url
  assert page.locator('#faceless-production').is_visible()
  ad=page.locator('#faceless-production video')
  assert ad.count()==1 and ad.locator('source').get_attribute('src')=='/universe/assets/faceless/promo.mp4'
  assert ad.locator('track[kind=captions]').get_attribute('src')=='/universe/assets/faceless/promo-en.vtt'
  ad.scroll_into_view_if_needed()
  ad.click()
  data=ad.evaluate("""async v=>{await v.play();await new Promise((resolve,reject)=>{let timeout=setTimeout(()=>reject(new Error('play timeout')),7000); const check=()=>{if(v.currentTime>0.1){clearTimeout(timeout);resolve()}else requestAnimationFrame(check)};check()});v.pause();return {w:v.videoWidth,h:v.videoHeight,d:v.duration}}""")
  assert data['w']>0 and data['h']>0 and 50<=data['d']<=53,data
  section=page.locator('#industry-motion-samples')
  assert section.locator('video, audio, iframe, a[href$=".mp4"]').count()==0
  samples=section.locator('.sample-card img')
  assert samples.count()==6
  for i in range(6):
   image=samples.nth(i)
   image.scroll_into_view_if_needed()
   page.wait_for_function("(i)=>{const x=document.querySelectorAll('#industry-motion-samples .sample-card img')[i];return x.complete && x.naturalWidth>0 && x.naturalHeight>0}",arg=i)
  assert section.locator('.sample-card details ol li').count()==18
  assert page.locator('#packages .price').all_text_contents()==['$297','$797','$1,497']
  section.locator('.sample-card').first.locator('a.cta').click()
  assert page.locator('#brief-project').is_visible()
  assert page.locator('#brief-industry').input_value()=='Hotels / resorts'
  page.locator('#faceless-production a[data-brief-service=faceless]').click()
  assert page.locator('#brief-package').input_value()=='Faceless video production — request a quote'
  assert page.locator('#brief-intent').input_value()=='Quote'
  page.locator('#brief-project').fill('Fictional test organization')
  page.locator('#brief-audience').fill('Educators, animated explainer, calm tone')
  page.locator('#brief-format').fill('Vertical YouTube Shorts')
  page.locator('#brief-date').fill('2027-02-10')
  page.locator('#brief-budget').fill('Quote requested')
  page.locator('#brief-region').fill('Spanish, Mexico')
  page.locator('#brief-materials').fill('Original script, owned materials')
  href=page.locator('#brief-open-email').get_attribute('href')
  url=urlsplit(href); vals=parse_qs(url.query)
  assert url.scheme=='mailto' and url.path=='contact@lityfied.com'
  assert set(vals)=={'subject','body'} and vals['subject']==['Lityfied quote request']
  assert 'Faceless video production' in vals['body'][0] and 'Spanish, Mexico' in vals['body'][0] and 'calm tone' in vals['body'][0]
  with page.expect_download() as event:
   page.locator('#brief-download').click()
  downloaded=json.loads(event.value.path().read_text())
  assert downloaded['schema']=='lityfied-commercial-brief/v1' and downloaded['fields']['service']=='Faceless video production — request a quote'
  page.locator('#project-packet summary').click()
  page.locator('#packet-file').set_input_files({'name':'lityfied-project-brief.json','mimeType':'application/json','buffer':event.value.path().read_bytes()})
  page.wait_for_function("document.getElementById('packet-project').value==='Fictional test organization'")
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  assert not [r for r in requests if r[0] not in ('GET','HEAD')],requests
  assert not [r for r in requests if '/universe/commercial-samples/' in r[1] and '.mp4' in r[1]],requests
  page.goto(base+'/commercial-studio.html?service=faceless&intent=quote#brief-builder',wait_until='domcontentloaded')
  assert page.locator('#brief-package').input_value()=='Faceless video production — request a quote'
  assert page.locator('#brief-intent').input_value()=='Quote'
  print(f'{width}px: exact alias, narrated ad, six decoded poster images, existing price cards, faceless deep link/prefill, fixed-recipient email, local brief download/reopen, no network writes passed')
  ctx.close()
 browser.close()
