"""Use exact local production HTML/JS/assets and route mapping; no external ad network."""
from pathlib import Path
from functools import partial
from threading import Thread
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
import os,re,time,json
root=Path(__file__).resolve().parents[1]/'public'
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  aliases={'/watch/advertise':'/universe/watch-advertise.html','/watch/advertise/demo':'/universe/house-delivery/demo.html','/watch/kids':'/universe/glowville-lanterns.html','/watch/mindset':'/universe/mindset.html','/watch':'/universe/tv.html'}
  self.path=aliases.get(self.path,self.path)
  return super().do_GET()
 def end_headers(self):
  policy="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; media-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
  if self.path=='/universe/house-delivery/demo.html':self.send_header('Content-Security-Policy',policy)
  if self.path=='/universe/watch-advertise.html':self.send_header('Content-Security-Policy',policy.replace("connect-src 'self'; media-src 'self'","connect-src 'none'; media-src 'none'"))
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
tag='/universe/house-delivery/house-bumper.vast.xml'
media='/universe/house-delivery/house-bumper.mp4'
content='/universe/lityfied-studio-ident.mp4'
xml=(root/tag.lstrip('/')).read_text()
def wait_video(page, suffix=None, seconds=1, require_playing=True):
 deadline=time.monotonic()+18
 while time.monotonic()<deadline:
  result=page.locator('video').evaluate('(v)=>({src:v.currentSrc,time:v.currentTime,paused:v.paused})')
  if result['time']>seconds and (not require_playing or not result['paused']) and (suffix is None or result['src'].endswith(suffix)):return
  time.sleep(.12)
 raise AssertionError((result,page.locator('#house-demo-status').inner_text()))
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 for mobile in [False,True]:
  ctx=browser.new_context(viewport={'width':390 if mobile else 1440,'height':844},is_mobile=mobile,has_touch=mobile)
  requests=[];outside=[];errors=[]
  def route(r):
   if r.request.url.startswith(base+'/'):r.continue_()
   else:outside.append(r.request.url);r.abort()
  ctx.route('**/*',route);page=ctx.new_page();page.on('request',lambda r:requests.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base+'/watch/advertise');page.get_by_role('link',name='Try the bumper player').click()
  expect(page.locator('#house-demo')).to_be_visible();assert not any(x.endswith((tag,media,content)) for x in requests)
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  page.get_by_text('House bumper transcript',exact=True).click();expect(page.get_by_text('Lityfied Studio. Independent entertainment. Explore sponsorship opportunities. Stay lit.',exact=True)).to_be_visible()
  parse=lambda s:page.evaluate('(async(x)=>{try{return (await import("/universe/house-delivery/demo.mjs")).parseHouseVast(x)}catch{return null}})',s)
  assert parse(xml)=={'media':media,'duration':10}
  for bad in [xml.replace('4.0','3.0'),xml.replace('http://www.iab.com/VAST','urn:untrusted'),xml.replace(' xmlns="http://www.iab.com/VAST"',''),xml.replace(media,'https://ads.example.com/evil.mp4'),xml.replace('data:text/plain,no-impression-recorded','https://ads.example.com/pixel'),xml.replace('<Linear>','<Linear><TrackingEvents/>'),xml.replace('delivery="progressive"','apiFramework="VPAID" delivery="progressive"'),xml.replace('00:00:10','00:00:11'),xml.replace('<InLine>','<Wrapper>'),xml.replace('width="1280"','width="640"'),xml.replace(' idValue="unknown"',''),'<!DOCTYPE VAST>'+xml,xml.replace('<?xml version="1.0" encoding="UTF-8"?>','<?xml-stylesheet href="https://ads.example.com/evil"?>'),xml+' '*8192]:
    assert parse(bad) is None
  page.locator('#house-demo-start').click();expect(page.locator('#house-demo')).to_have_attribute('data-phase','bumper',timeout=6000)
  wait_video(page,media)
  state=page.locator('video').evaluate('(v)=>({width:v.videoWidth,height:v.videoHeight,duration:v.duration,time:v.currentTime,muted:v.muted})')
  assert state['width']==1280 and state['height']==720 and abs(state['duration']-10)<.15 and not state['muted'],state
  if os.getenv('HOUSE_QA_SCREENSHOTS'):page.locator('#house-demo').screenshot(path=os.path.join(os.environ['HOUSE_QA_SCREENSHOTS'],'house-mobile.png' if mobile else 'house-desktop.png'))
  expect(page.locator('#house-demo')).to_have_attribute('data-phase','content',timeout=17000)
  wait_video(page,content)
  assert any(x.endswith(tag) for x in requests) and any(x.endswith(media) for x in requests) and any(x.endswith(content) for x in requests)
  expect(page.locator('#house-demo-status')).to_contain_text('House bumper completed.')
  assert not outside and not errors,(outside,errors)
  assert page.evaluate('localStorage.length===0&&sessionStorage.length===0&&document.cookie===""')
  print(('MOBILE' if mobile else 'DESKTOP')+' actual narrated bumper '+json.dumps(state)+' -> owned ident advanced; no external requests or storage',flush=True)
  ctx.close()
 for case in ['skip','tag404','badxml','media404','slow-first-party','family','licensed']:
  ctx=browser.new_context(viewport={'width':390,'height':844});page=ctx.new_page();requests=[];outside=[]
  page.on('request',lambda r:requests.append(r.url))
  def fail(r):
   if not r.request.url.startswith(base+'/'):outside.append(r.request.url);r.abort();return
   if case=='slow-first-party' and r.request.url.endswith(tag):time.sleep(5.0)
   if case=='slow-first-party' and r.request.url.endswith(media) and requests.count(r.request.url)==1:time.sleep(6.0)
   if case=='tag404' and r.request.url.endswith(tag):r.fulfill(status=404,body='Not found');return
   if case=='badxml' and r.request.url.endswith(tag):r.fulfill(status=200,content_type='application/xml',body=xml.replace(media,'https://ads.example.com/evil.mp4'));return
   if case=='media404' and r.request.url.endswith(media):r.fulfill(status=404,body='Not found');return
   r.continue_()
  ctx.route('**/*',fail)
  page.goto(base+('/watch/kids' if case=='family' else '/watch/mindset' if case=='licensed' else '/watch/advertise/demo'))
  if case in ['family','licensed']:
   assert page.locator('#house-demo').count()==0 and not any('/house-delivery/' in x for x in requests)
   print(case+' route no ad markup/module/tag/asset requests',flush=True)
  else:
   page.locator('#house-demo-start').click()
   if case=='skip':page.locator('#house-demo-skip').click()
   if case=='slow-first-party':
    expect(page.locator('#house-demo')).to_have_attribute('data-phase','bumper',timeout=14000)
    wait_video(page,media,seconds=.1)
    expect(page.locator('#house-demo')).to_have_attribute('data-phase','content',timeout=24000)
    expect(page.locator('#house-demo-status')).to_contain_text('House bumper completed.')
   else:expect(page.locator('#house-demo')).to_have_attribute('data-phase','content',timeout=7000)
   wait_video(page,content,require_playing=False)
   assert not outside,outside
   print(case+' passed: '+page.locator('#house-demo-status').inner_text(),flush=True)
  ctx.close()
 browser.close()
