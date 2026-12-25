"""Offline repeatable CSP/browser regression; optional exact remote player proof.
Set VERIFY_VPRO_REMOTE=1 for bounded real external media test (not CI).
"""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import os,re
ROOT=Path(__file__).resolve().parents[1]
config=(ROOT/'next.config.ts').read_text()
match=re.search(r"\['/watch/mindset','/universe/mindset.html'\].*?value: \"([^\"]+)\"",config,re.S)
assert match,'CSP missing'
CSP=match[1]
sources=[
 ('donald-hoffman','https://peertube.beeldengeluid.nl/static/webseed/10e8d4ab-7007-40c8-84b2-eab301d8f181-1080.mp4',2921.92,'https://themindoftheuniverse.org/play?id=Donald_Hoffman'),
 ('john-list','https://peertube.beeldengeluid.nl/static/webseed/305df4b1-5001-4b9d-81c2-11cb0be5047e-1080.mp4',2940.72,'https://themindoftheuniverse.org/play?id=John_List'),
 ('pascale-fung','https://peertube.beeldengeluid.nl/static/webseed/95a2b105-2eef-4ccf-acf7-a833fd0c340d-1080.mp4',2621.04,'https://themindoftheuniverse.org/play?id=Pascale_Fung'),
 ('hans-clevers','https://peertube.beeldengeluid.nl/static/webseed/67d535d1-f98c-4612-bd6a-8b2749ca102b-1080.mp4',4040.48,'https://themindoftheuniverse.org/play?id=Hans_Clevers'),
 ('miguel-nicolelis', 'https://peertube.beeldengeluid.nl/static/webseed/1ab7942f-4b91-401b-8df7-f7c157aae6a6-1080.mp4', 4469.92, 'https://themindoftheuniverse.org/play?id=Miguel_Nicolelis'),
 ('yoshua-bengio', 'https://peertube.beeldengeluid.nl/static/webseed/409c9d19-0410-4ad9-8d57-b10be60c1356-1080.mp4', 5458.36, 'https://themindoftheuniverse.org/play?id=Yoshua_Bengio')]
offers=[
 ('donald-hoffman','where','Where Illusions End and Illumination Begins'),
 ('john-list','why','Why Being Poor Is Expensive')]
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/watch/mindset':self.path='/universe/mindset.html'
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',CSP);self.send_header('Referrer-Policy','no-referrer')
  super().end_headers()
 def log_message(self,*args):pass
s=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT/'public')));Thread(target=s.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{s.server_port}'
remote=os.getenv('VERIFY_VPRO_REMOTE')=='1'
try:
 with sync_playwright() as p:
  opts={'executable_path':os.getenv('CHROMIUM','/tmp/chromium'),'args':['--no-sandbox','--disable-dev-shm-usage']}
  if remote and os.environ.get('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY'],'bypass':'127.0.0.1,localhost'}
  b=p.chromium.launch(**opts)
  for width,height in [(390,844),(1440,900)]:
   page=b.new_page(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,ignore_https_errors=remote)
   req=[];responses=[];errors=[];blocked=[]
   page.on('request',lambda r:req.append((r.url,r.headers)) if not r.url.startswith(origin) else None)
   page.on('response',lambda r:responses.append((r.url,r.status)) if not r.url.startswith(origin) else None)
   page.on('pageerror',lambda e:errors.append(str(e)))
   if not remote:
    # Playwright globs with a single star do not match URL path separators.
    # Match every HTTPS URL prefix so CI never accidentally streams real media.
    def block_external(route):
     blocked.append(route.request.url);route.abort()
    page.route(re.compile(r'^https://'),block_external)
   page.goto(origin+('/watch/mindset' if width<500 else '/universe/mindset.html'))
   expect(page.get_by_role('heading',name='Mindset & Soul',exact=True)).to_be_visible()
   expect(page.locator('button[data-interview]')).to_have_count(6)
   expect(page.locator('#mindset-player')).to_be_hidden()
   expect(page.get_by_role('heading',name='Physiology & Body',exact=True)).to_be_visible()
   expect(page.locator('.book-offer')).to_have_count(2)
   for id,sku,title in offers:
    article=page.locator('#'+id)
    link=article.get_by_role('link',name='Shop '+title+' at Lit Gnosis')
    expect(link).to_have_attribute('href','https://litgnosis.com/books/checkout?locale=en&sku='+sku+'-hc')
    expect(link).to_have_attribute('rel','noreferrer')
    expect(article.locator('.book-offer-disclosure')).to_contain_text('no VPRO or interviewee endorsement')
    expect(article.locator('.book-offer')).to_be_visible();cover=article.locator('.book-offer-cover');cover.scroll_into_view_if_needed()
    page.wait_for_function('(img)=>img.complete&&img.naturalWidth>0&&img.currentSrc.startsWith(location.origin)',arg=cover.element_handle(),timeout=10000)
    rect=link.bounding_box();assert rect and rect['height']>=44 and rect['width']<=width
   assert not req,req;assert page.locator('video').count()==0
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   for i,src,duration,official in sources:
    button=page.locator(f'#{i} button[data-interview]')
    button.click()
    expect(page.locator('#mindset-player')).to_be_visible()
    expect(page.locator('#mindset-source')).to_have_attribute('href',official)
    expect(page.locator('#mindset-caption-status')).to_contain_text('Dutch' if i=='hans-clevers' else 'English')
    if remote:
     expect(page.locator('#mindset-status')).to_contain_text('Playing from',timeout=35000)
     page.wait_for_function("()=>{const v=document.querySelector('video');return v&&v.currentTime>1&&v.videoHeight>=720&&v.textTracks[0]?.cues?.length>400}",timeout=15000)
     video=page.locator('video')
     meta=video.evaluate("v=>({duration:v.duration,w:v.videoWidth,h:v.videoHeight,t:v.currentTime,volume:v.volume,muted:v.muted,paused:v.paused,decodedAudioBytes:v.webkitAudioDecodedByteCount,captionCues:v.textTracks[0].cues.length,captionMode:v.textTracks[0].mode,captionKind:v.textTracks[0].kind})")
     assert abs(meta['duration']-duration)<.1 and meta['h']>=720 and meta['w']>=1280 and not meta['muted'] and meta['volume']>0 and not meta['paused'],meta
     assert meta.get('decodedAudioBytes',0)>0 and meta['captionCues']=={'donald-hoffman':466,'john-list':426,'pascale-fung':472,'hans-clevers':744,'miguel-nicolelis':808,'yoshua-bengio':919}[i],meta
     assert meta['captionKind']==('subtitles' if i=='hans-clevers' else 'captions'),meta
     time1=meta['t'];page.wait_for_timeout(1000);assert video.evaluate('v=>v.currentTime')>time1+.25
     assert any(u==src and status==206 for u,status in responses),(src,responses)
     print('PASS exact real publisher playback',width,i,meta,flush=True)
    else:
     expect(page.locator('#mindset-status')).to_contain_text('Open the verified publisher source',timeout=8000)
     expect(page.locator('video')).to_have_count(0)
    relevant=[(u,h) for u,h in req if u==src]
    assert relevant and not any(h.get('referer') or h.get('cookie') for u,h in relevant),req
    page.locator('#mindset-stop').click()
    expect(page.locator('#mindset-player')).to_be_hidden();assert page.locator('video').count()==0
    expect(button).to_be_focused()
   assert not errors,errors
   assert set(u for u,_ in req)=={x[1] for x in sources},req
   if not remote:assert set(blocked)=={x[1] for x in sources},blocked
   assert page.evaluate('localStorage.length===0&&sessionStorage.length===0&&document.cookie===""')
   if not remote:
    # Real user-initiated external link navigation, intercepted with a private
    # fixture so the browser never contacts checkout, enters details or pays.
    handoffs=[]
    for id,sku,title in offers:
     target='https://litgnosis.com/books/checkout?locale=en&sku='+sku+'-hc'
     def handoff(route):
      handoffs.append((route.request.url,route.request.method,route.request.headers))
      route.fulfill(status=200,content_type='text/html',body='<title>Store handoff fixture — no checkout contacted</title>')
     page.route(re.compile('^'+re.escape(target)+'$'),handoff)
     page.locator('#'+id).get_by_role('link',name='Shop '+title+' at Lit Gnosis').click()
     expect(page).to_have_url(target)
     assert handoffs[-1][0]==target and handoffs[-1][1]=='GET' and not handoffs[-1][2].get('referer'),handoffs[-1]
     page.goto(origin+('/watch/mindset' if width<500 else '/universe/mindset.html'))
    assert len(handoffs)==2
   print('PASS',width,'native standalone source boundaries, local captions path, original attribution; no passive egress/storage',flush=True)
   page.close()
  b.close()
finally:s.shutdown()
