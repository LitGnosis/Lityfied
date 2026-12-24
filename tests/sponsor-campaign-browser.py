"""Actual local first-party pre/mid-roll preview; no external ad fetch or public impressions."""
from pathlib import Path
from functools import partial
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright, expect
import json, os, re
root=Path(__file__).resolve().parents[1]/'public'
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
 def send_head(self):
  self.remaining=None
  m=re.fullmatch(r'bytes=(\d+)-(\d*)',self.headers.get('Range',''));f=Path(self.translate_path(self.path))
  if not m or not f.is_file():return super().send_head()
  n=f.stat().st_size;first=int(m[1]);last=min(n-1,int(m[2]) if m[2] else n-1)
  if first>last:self.send_error(416);return None
  fp=f.open('rb');fp.seek(first);self.remaining=last-first+1
  self.send_response(206);self.send_header('Content-Type',self.guess_type(str(f)));self.send_header('Accept-Ranges','bytes');self.send_header('Content-Range',f'bytes {first}-{last}/{n}');self.send_header('Content-Length',str(self.remaining));self.end_headers();return fp
 def copyfile(self,s,o):
  if self.remaining is None:return super().copyfile(s,o)
  while self.remaining:
   b=s.read(min(65536,self.remaining))
   if not b:break
   o.write(b);self.remaining-=len(b)
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_port}'
xml=b'<VAST version="4.3"><Ad id="a"><InLine><AdTitle>Fixture promo</AdTitle><Impression>https://ads.example.com/imp</Impression><Creatives><Creative><Linear><Duration>00:00:19.008</Duration><TrackingEvents><Tracking event="start">https://ads.example.com/track</Tracking></TrackingEvents><MediaFiles><MediaFile delivery="progressive" type="video/mp4" width="640" height="360"><![CDATA[https://ads.example.com/demo.mp4]]></MediaFile></MediaFiles></Linear></Creative></Creatives></InLine></Ad></VAST>'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--mute-audio'])
 for mobile in [False,True]:
  ctx=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844},is_mobile=mobile,has_touch=mobile,accept_downloads=True);page=ctx.new_page();errors=[];outside=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') or r.request.url.startswith('blob:') else (outside.append(r.request.url),r.abort()))
  page.goto(base+'/corporate/sponsor-campaign.html')
  page.locator('#title').fill('Private test campaign');page.locator('#organization').fill('Fixture studio')
  page.locator('#consent').check();page.locator('#campaign button[type=submit]').click()
  expect(page.locator('#plan-status')).to_contain_text('Proposal validated')
  page.locator('#vast').set_input_files({'name':'fixture.xml','mimeType':'application/xml','buffer':xml});page.locator('#inspect').click()
  expect(page.locator('#vast-status')).to_contain_text('metadata reviewed')
  expect(page.locator('#vast-result')).to_contain_text('1 tracking event')
  with page.expect_download() as dl:page.locator('#export').click()
  data=json.loads(Path(dl.value.path()).read_text());assert data['proposal']['publicDelivery'] is False and data['vastPreview']['networkRequests']==0
  # Real browser DOMParser, no fetched resources: review a sharply constrained VAST subset.
  sample=xml.decode()
  parse=lambda value:page.evaluate('(xml)=>{try{return {ok:true,result:window.LityfiedSponsorCampaign.inspectVast(xml,DOMParser)}}catch(e){return {ok:false,error:e.message}}}',value)
  external=parse(sample);assert external['ok'] and external['result']['ads'][0]['localPreviewEligible'] is False
  known=sample.replace('https://ads.example.com/demo.mp4','https://lityfied.com/universe/lityfied-studio-ident.mp4').replace('width="640" height="360"','width="1280" height="720"').replace('https://ads.example.com/track','https://ads.example.com/track/[CACHEBUSTING]?error=[ERRORCODE]')
  result=parse('<?xml version="1.0" encoding="UTF-8"?>'+known);assert result['ok'],result
  reviewed=result['result'];ad=reviewed['ads'][0];assert ad['localPreviewEligible'] and ad['macroNames']==['CACHEBUSTING','ERRORCODE'];assert ad['impressionReferences']==1 and ad['trackingEvents']==1 and reviewed['networkRequests']==reviewed['publicImpressions']==0 and reviewed['deliveryAuthorized'] is False and ad['deliveryAuthorized'] is False
  for version in ['3.0','4.0','4.1','4.2','4.3']:assert parse(sample.replace('4.3',version))['ok'],version
  for variant in [known.replace('19.008','19.0'),known.replace('1280','640'),known.replace('lityfied-studio-ident.mp4','lityfied-studio-ident.mp4?x=1')]:
   decision=parse(variant);assert decision['ok'] and not decision['result']['ads'][0]['localPreviewEligible'],decision
  variants={
   'xxe':'<!DOCTYPE VAST [<!ENTITY x SYSTEM "file:///etc/passwd">]>'+sample,
   'stylesheet':'<?xml-stylesheet href="https://ads.example.com/evil"?>'+sample,
   'wrapper':sample.replace('<InLine>','<Wrapper>').replace('</InLine>','</Wrapper>'),
   'hidden-wrapper':sample.replace('</InLine>','<Wrapper/></InLine>'),
   'extension':sample.replace('</InLine>','<Extensions><Extension><evil/></Extension></Extensions></InLine>'),
   'verification':sample.replace('</InLine>','<AdVerifications><Verification><JavaScriptResource>https://ads.example.com/evil.js</JavaScriptResource></Verification></AdVerifications></InLine>'),
   'version':sample.replace('4.3','4.99'),
   'namespace':sample.replace('<VAST version','<VAST xmlns="urn:untrusted" version'),
   'duplicate-inline':sample.replace('</InLine>','</InLine><InLine/>'),
   'duplicate-duration':sample.replace('</Duration>','</Duration><Duration>00:00:15</Duration>'),
   'duration-zero':sample.replace('00:00:19.008','00:00:00'),
   'duration-fractional':sample.replace('00:00:19.008','00:00:00.500'),
   'duration-invalid':sample.replace('00:00:19.008','00:01:60'),
   'duration-overlong':sample.replace('00:00:19.008','00:02:01'),
   'bad-dimensions':sample.replace('width="640"','width="4097"'),
   'private-media':sample.replace('https://ads.example.com/demo.mp4','https://127.0.0.1/demo.mp4'),
   'private-impression':sample.replace('https://ads.example.com/imp','https://169.254.169.254/latest'),
   'local-tracker':sample.replace('https://ads.example.com/track','https://localhost.localdomain/track'),
   'userinfo':sample.replace('https://ads.example.com/imp','https://user:secret@ads.example.com/imp'),
   'sensitive-query':sample.replace('https://ads.example.com/track','https://ads.example.com/track?token=sensitive'),
   'unknown-macro':sample.replace('https://ads.example.com/track','https://ads.example.com/track/[UNKNOWN]'),
   'encoded-macro':sample.replace('https://ads.example.com/track','https://ads.example.com/track/%5BCACHEBUSTING%5D'),
   'macro-host':sample.replace('https://ads.example.com/track','https://[CACHEBUSTING].example.com/track'),
   'macro-media':sample.replace('https://ads.example.com/demo.mp4','https://ads.example.com/[ASSETURI]/demo.mp4'),
   'media-framework':sample.replace('<MediaFile delivery','<MediaFile apiFramework="VPAID" delivery'),
   'javascript-click':sample.replace('</MediaFiles>','</MediaFiles><VideoClicks><ClickThrough>javascript:alert(1)</ClickThrough></VideoClicks>'),
   'bad-event':sample.replace('event="start"','event=""'),
   'oversize':sample+' '*262145,
  }
  for label,bad in variants.items():assert not parse(bad)['ok'],label
  assert 'demo.mp4' not in json.dumps(external['result']) and 'ads.example.com' in json.dumps(external['result'])
  page.locator('#vast').set_input_files({'name':'evil.xml','mimeType':'application/xml','buffer':b'<!DOCTYPE VAST [<!ENTITY x SYSTEM "https://ads.example.com/evil">]><VAST version="4.3">&x;</VAST>'});page.locator('#inspect').click();expect(page.locator('#vast-status')).to_contain_text('forbidden declarations')
  page.locator('#play').click();page.wait_for_function("()=>document.querySelector('video').currentSrc.includes('lityfied-studio-ident.mp4')&&document.querySelector('video').currentTime>0.25",timeout=15000);expect(page.locator('#starts')).to_have_text('1')
  if not mobile:
   # Allow actual 19 seconds of playing, do not fake ended event.
   page.wait_for_function("()=>document.querySelector('video').currentSrc.includes('the-borrowed-door.mp4')&&document.querySelector('video').currentTime>0.25",timeout=30000);expect(page.locator('#completes')).to_have_text('1')
  else:
   page.locator('#skip').click();page.wait_for_function("()=>document.querySelector('video').currentSrc.includes('the-borrowed-door.mp4')&&document.querySelector('video').currentTime>0.25",timeout=12000);expect(page.locator('#completes')).to_have_text('0')
  page.locator('#play').click();page.wait_for_function("()=>document.querySelector('video').currentSrc.includes('the-borrowed-door.mp4')&&document.querySelector('video').currentTime>0.25",timeout=12000);expect(page.locator('#starts')).to_have_text('1')
  page.locator('#placement').select_option('mid-roll');page.locator('#campaign button[type=submit]').click();page.locator('#play').click();page.wait_for_function("()=>document.querySelector('video').currentTime>0.25",timeout=12000)
  page.locator('video').evaluate('(v)=>{v.currentTime=17.2}')
  page.wait_for_function("()=>document.querySelector('video').currentSrc.includes('lityfied-studio-ident.mp4')&&document.querySelector('video').currentTime>0.25",timeout=12000);page.locator('#skip').click()
  page.wait_for_function("()=>document.querySelector('video').currentSrc.includes('the-borrowed-door.mp4')&&document.querySelector('video').currentTime>17",timeout=12000)
  expect(page.locator('#starts')).to_have_text('1');page.locator('#reset').click();expect(page.locator('#starts')).to_have_text('0')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
  assert not errors,errors;assert not outside,outside
  print(('mobile' if mobile else 'desktop')+' PASS 28 hostile VAST fixtures, 5 versions, local allowlist/metadata-only approval, real MP4, pre-roll/cap, mid-roll resume, VAST local review, private export, no external requests')
  ctx.close()
 browser.close()
srv.shutdown()
