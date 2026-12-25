"""Actual local metadata and proposal review after withdrawn playback removal; no external ad fetch or public impressions."""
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
  data=json.loads(Path(dl.value.path()).read_text());assert data['proposal']['publicDelivery'] is False and data['vastPreview']['networkRequests']==0 and data['localPreview'] is None and data['proposal']['frequencyCapPerPreviewSession'] is None
  # Real browser DOMParser, no fetched resources: review a sharply constrained VAST subset.
  sample=xml.decode()
  parse=lambda value:page.evaluate('(xml)=>{try{return {ok:true,result:window.LityfiedSponsorCampaign.inspectVast(xml,DOMParser)}}catch(e){return {ok:false,error:e.message}}}',value)
  external=parse(sample);assert external['ok'] and external['result']['ads'][0]['localPreviewEligible'] is False
  known=sample.replace('https://ads.example.com/demo.mp4','https://lityfied.com/universe/lityfied-studio-ident.mp4').replace('width="640" height="360"','width="1280" height="720"').replace('https://ads.example.com/track','https://ads.example.com/track/[CACHEBUSTING]?error=[ERRORCODE]')
  result=parse('<?xml version="1.0" encoding="UTF-8"?>'+known);assert result['ok'],result
  reviewed=result['result'];ad=reviewed['ads'][0];assert ad['localPreviewEligible'] is False and ad['knownFirstPartyMetadataMatch'] and ad['macroNames']==['CACHEBUSTING','ERRORCODE'];assert ad['impressionReferences']==1 and ad['trackingEvents']==1 and reviewed['networkRequests']==reviewed['publicImpressions']==0 and reviewed['deliveryAuthorized'] is False and ad['deliveryAuthorized'] is False
  for version in ['3.0','4.0','4.1','4.2','4.3']:assert parse(sample.replace('4.3',version))['ok'],version
  for variant in [known.replace('19.008','19.0'),known.replace('1280','640'),known.replace('lityfied-studio-ident.mp4','lityfied-studio-ident.mp4?x=1')]:
   decision=parse(variant);assert decision['ok'] and not decision['result']['ads'][0]['knownFirstPartyMetadataMatch'],decision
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
  # VMAP 1.0 review uses the same adult file input and exporter; no ad calls.
  fixture=root.parent/'tests/fixtures/sponsor-ad-review/house-ident.review.vmap.xml'
  vmap=fixture.read_text()
  parse_vmap=lambda value:page.evaluate('(xml)=>{try{return {ok:true,result:window.LityfiedSponsorCampaign.inspectAdDocument(xml,DOMParser,XMLSerializer)}}catch(e){return {ok:false,error:e.message}}}',value)
  checked=parse_vmap(vmap);assert checked['ok'],checked
  vm=checked['result'];assert vm['format']=='VMAP 1.0' and vm['networkRequests']==vm['publicImpressions']==0 and vm['deliveryAuthorized'] is False
  assert vm['policy']=={'activeDelivery':False,'adultOnly':True,'familyDelivery':False,'ownedProgramOrExplicitLicensedCommercialAuthorizationRequired':True,'inventoryConfirmed':False}
  assert [x['offset']['value'] for x in vm['breaks']]==['start','00:08:00']
  assert all(x['mode']=='inline-vast-review-only' and x['adCount']==1 and x['proposedDurationSeconds']==19.008 and not x['deliveryAuthorized'] for x in vm['breaks'])
  assert len(vm['ads'])==2 and all(x['knownFirstPartyMetadataMatch'] and not x['localPreviewEligible'] and not x['deliveryAuthorized'] for x in vm['ads'])
  vmap_root='<vmap:VMAP xmlns:vmap="http://www.iab.net/videosuite/vmap" version="1.0">'
  empty=parse_vmap(vmap_root+'</vmap:VMAP>');assert empty['ok'] and empty['result']['breaks']==[]
  tag='<vmap:AdTagURI templateType="vast3"><![CDATA[https://ads.example.com/private-tag?macro=[CACHEBUSTING]]]></vmap:AdTagURI>'
  ref_break='<vmap:AdBreak timeOffset="25%" breakType="linear"><vmap:AdSource id="ref" allowMultipleAds="false" followRedirects="true">'+tag+'</vmap:AdSource><vmap:TrackingEvents><vmap:Tracking event="breakStart">https://ads.example.com/secret-tracker</vmap:Tracking></vmap:TrackingEvents></vmap:AdBreak>'
  referenced=parse_vmap(vmap_root+ref_break+'</vmap:VMAP>');assert referenced['ok'],referenced
  ref=referenced['result']['breaks'][0];assert ref['mode']=='unfetched-tag-metadata-only' and ref['tagOrigin']=='https://ads.example.com' and ref['macroNames']==['CACHEBUSTING'] and ref['trackingEvents']==1 and ref['redirectsFollowed'] is False and ref['adCount'] is None
  assert 'private-tag' not in json.dumps(referenced) and 'secret-tracker' not in json.dumps(referenced)
  invalid={
   'xxe':'<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]>'+vmap,
   'stylesheet':'<?xml-stylesheet href="https://ads.example.com/evil"?>'+vmap,
   'namespace':vmap.replace('http://www.iab.net/videosuite/vmap','urn:other'),
   'version':vmap.replace('version="1.0">','version="2.0">'),
   'nonlinear':vmap.replace('breakType="linear"','breakType="nonlinear"'),
   'duplicate':vmap.replace('timeOffset="00:08:00"','timeOffset="start"'),
   'order':vmap.replace('timeOffset="start"','timeOffset="00:10:00"'),
   'repeat':vmap.replace('timeOffset="start"','timeOffset="start" repeatAfter="00:05:00"'),
   'live':vmap.replace('timeOffset="00:08:00"','timeOffset="#1"'),
   'invalid-time':vmap.replace('timeOffset="00:08:00"','timeOffset="00:08:60"'),
   'bad-percent':vmap.replace('timeOffset="00:08:00"','timeOffset="101%"'),
   'duplicate-id':vmap.replace('breakId="proposed-mid"','breakId="proposed-pre"'),
   'duplicate-source':vmap.replace('</vmap:AdSource>','</vmap:AdSource><vmap:AdSource/>',1),
   'bad-bool':vmap.replace('followRedirects="false"','followRedirects="yes"'),
   'nested-wrapper':vmap.replace('<InLine>','<Wrapper>').replace('</InLine>','</Wrapper>'),
   'custom-ad':vmap.replace('VASTAdData','CustomAdData'),
   'extension':vmap.replace('</vmap:VMAP>','<vmap:Extensions/></vmap:VMAP>'),
   'onload':vmap.replace('breakType="linear"','breakType="linear" onclick="evil()"'),
   'private-tag':vmap_root+ref_break.replace('https://ads.example.com/private-tag','https://127.0.0.1/private-tag')+'</vmap:VMAP>',
   'secret-tag':vmap_root+ref_break.replace('?macro=[CACHEBUSTING]','?token=secret')+'</vmap:VMAP>',
   'bad-template':vmap_root+ref_break.replace('templateType="vast3"','templateType="proprietary"')+'</vmap:VMAP>',
   'missing-cdata':vmap_root+ref_break.replace('<![CDATA[','').replace(']]>','')+'</vmap:VMAP>',
   'bad-event':vmap_root+ref_break.replace('breakStart','unknown')+'</vmap:VMAP>',
   'unknown-macro':vmap_root+ref_break.replace('[CACHEBUSTING]','[UNKNOWN]')+'</vmap:VMAP>',
   'oversize':vmap+' '*262145,
  }
  for label,bad in invalid.items():assert not parse_vmap(bad)['ok'],label
  page.locator('#vast').set_input_files(str(fixture));page.locator('#inspect').click()
  expect(page.locator('#vast-status')).to_contain_text('VMAP 1.0 · 2 proposed break(s)')
  expect(page.locator('#vast-result')).to_contain_text('Proposed break 00:08:00')
  with page.expect_download() as dl:page.locator('#export').click()
  exported=json.loads(Path(dl.value.path()).read_text());assert exported['vastPreview']['format']=='VMAP 1.0' and exported['localPreview'] is None and not exported['vastPreview']['deliveryAuthorized']
  assert page.locator('video,#play,#skip,#reset,#cap').count()==0
  assert page.get_by_role('button',name='Validate proposal').is_enabled()
  assert page.locator('#channel option').all_inner_texts()==['Original video proposal (review only)','Adult audio proposal (review only)']
  assert page.locator('#mail').get_attribute('href').startswith('mailto:contact@lityfied.com?')
  assert page.locator('#export').is_enabled()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
  assert not errors,errors;assert not outside,outside
  print(('mobile' if mobile else 'desktop')+' PASS 28 hostile VAST fixtures, 5 versions, 25 hostile VMAP cases, inline + inert-reference VMAP review, known first-party metadata matching, no retired playback controls, local VAST review, private export, no external requests')
  ctx.close()
 browser.close()
srv.shutdown()
