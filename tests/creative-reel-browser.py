"""Creative showcase device/playback QA. Uses verified assets in public; never publishes test media.
Set CREATIVE_REEL_BASE to an existing local Next server or production base for direct-route verification.
Otherwise route the exact static candidate locally, under the intended restrictive CSP.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse
import json,os,mimetypes,re

public=Path(os.environ.get('CREATIVE_REEL_PUBLIC_DIR',Path(__file__).resolve().parents[1]/'public'))
manifest=json.loads((public/'studio-licensing/creative-reel/manifest.json').read_text())
base=os.environ.get('CREATIVE_REEL_BASE','').rstrip('/')
origin=base or 'https://lityfied.test'
route='/studio-licensing/creative-reel'
csp="default-src 'none'; script-src 'none'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.mp4':'video/mp4','.vtt':'text/vtt; charset=utf-8'}
def static(req):
 u=urlparse(req.request.url)
 if u.netloc!='lityfied.test':req.abort();return
 p=u.path.lstrip('/')
 if p==route.lstrip('/'):p+='.'+'html'
 f=public/p
 if not f.is_file():req.fulfill(status=404,body='not found');return
 body=f.read_bytes();status=200;h={'Content-Type':types.get(f.suffix,'application/octet-stream'),'Content-Security-Policy':csp,'Referrer-Policy':'no-referrer','Accept-Ranges':'bytes'}
 if f.suffix=='.mp4' and 'range' in req.request.headers:
  m=re.fullmatch(r'bytes=(\d+)-(\d*)',req.request.headers['range'])
  if m:
   n=len(body);a=int(m.group(1));b=min(n-1,int(m.group(2))) if m.group(2) else n-1
   if 0<=a<=b<n:status=206;h['Content-Range']=f'bytes {a}-{b}/{n}';body=body[a:b+1]
 h['Content-Length']=str(len(body));req.fulfill(status=status,body=body,headers=h)
with sync_playwright() as pw:
 opts={'args':['--no-sandbox','--disable-dev-shm-usage']}
 if os.environ.get('CHROMIUM'):opts['executable_path']=os.environ['CHROMIUM']
 if base.startswith('https://') and os.environ.get('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY']}
 browser=pw.chromium.launch(**opts)
 for width in (390,1440):
  c=browser.new_context(viewport={'width':width,'height':844 if width==390 else 900},is_mobile=width<500,has_touch=width<500,ignore_https_errors=True,reduced_motion='reduce')
  p=c.new_page();requests=[];failures=[];responses=[];outside=[]
  p.on('request',lambda r:requests.append(r.url))
  p.on('pageerror',lambda e:failures.append(str(e)))
  p.on('response',lambda r:responses.append((r.url,r.status)))
  if not base:p.route('**/*',static)
  result=p.goto(origin+route,wait_until='networkidle',timeout=45000)
  assert result.status==200 and "media-src 'self'" in result.headers.get('content-security-policy',''),result.headers
  assert ' '.join(p.locator('h1').inner_text().split())=='Lityfied Studios × Lit Gnosis — Original Creative Showcase'
  assert p.locator('article.case').count()==len(manifest['items'])
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert p.evaluate('!localStorage.length&&!sessionStorage.length&&!document.cookie')
  assert p.locator('video[controls][playsinline][preload=none]:not([autoplay])').count()==len(manifest['items'])
  assert p.locator('video').evaluate_all('(vs)=>vs.every(v=>v.paused&&v.currentTime===0)')
  assert p.locator('track[default]').count()==0
  assert p.locator('video').evaluate_all('(vs)=>vs.every(v=>v.textTracks[0]?.mode!=="showing")')
  if os.environ.get('CREATIVE_REEL_SCREENSHOTS'):p.screenshot(path=str(Path(os.environ['CREATIVE_REEL_SCREENSHOTS'])/f'showcase-{width}.png'),full_page=True)
  for item in manifest['items']:
   card=p.locator('#'+item['id']);vid=card.locator('video')
   vid.scroll_into_view_if_needed();vid.click()
   vid.evaluate('(v)=>v.paused?v.play():Promise.resolve()')
   # The on-screen captions remain; deliberately enable the optional English track for the QA check.
   vid.evaluate('(v)=>{v.textTracks[0].mode="showing"}')
   p.wait_for_function('(id)=>{let v=document.querySelector("#"+id+" video");return !v.paused&&v.readyState>=2&&v.currentTime>=.25&&v.videoWidth>0&&v.videoHeight>0&&v.textTracks[0]?.cues?.length>0}',arg=item['id'],timeout=25000)
   data=vid.evaluate('(v)=>({w:v.videoWidth,h:v.videoHeight,duration:v.duration,time:v.currentTime,audio:v.webkitAudioDecodedByteCount,muted:v.muted,cues:v.textTracks[0].cues.length})')
   m=item['media'];assert abs(data['duration']-m['durationMs']/1000)<.12,data
   # Non-square sample aspect can alter display width by one pixel; the manifest uses encoded pixels.
   assert abs(data['w']-m['width'])<=2 and abs(data['h']-m['height'])<=2,data
   assert not data['muted'] and data['audio']>0,data
   vid.evaluate('(v)=>v.pause()')
   transcript=card.locator('details').first;transcript.locator('summary').click()
   assert transcript.locator('ol li').first.is_visible()
   transcript.locator('summary').click()
   assert any(url==origin+'/studio-licensing/creative-reel/'+item['id']+'.mp4' and status==206 for url,status in responses),responses
   print(width,item['id'],'playback, sound decode, captions, HTTP206',data,flush=True)
  assert not failures,failures
  assert all(url.startswith(origin+'/') or url==origin for url in requests),requests
  assert p.evaluate('!localStorage.length&&!sessionStorage.length&&!document.cookie')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  print(width,'showcase responsive, native controls, all declared examples, no external requests or storage',flush=True);c.close()
 browser.close()
