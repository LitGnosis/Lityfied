"""Exact adult route CSP; optional bounded actual publisher audio/seek/rollover.
VERIFY_VPRO_REMOTE=1 uses original publisher bytes; never proxies in production."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
import json,os,re,subprocess
ROOT=Path(__file__).resolve().parents[1]
CSP=re.search(r"\['/watch/live','/watch/tv','/universe/live-guide.html','/universe/tv-mode.html'\].*?value: \"([^\"]+)\"",(ROOT/'next.config.ts').read_text(),re.S)[1]
epoch=1798070400000
sample=epoch+7500
remote=os.getenv('VERIFY_VPRO_REMOTE')=='1'
pairs=json.loads(subprocess.check_output(['node','-e',"const c=require('./public/universe/live-guide-core.js');console.log(JSON.stringify(c.channels.filter(x=>['culture','cosmos','life'].includes(x.id)).map(x=>({id:x.id,programs:x.programs.slice(0,2)}))))"],cwd=ROOT))
assert [p['id'] for p in pairs]==['culture','cosmos','life']
for pack in pairs:
 for row in pack['programs']:
  row['count']=len(re.findall(r'(?m)^\d\d:\d\d:\d\d\.\d{3} --> ',(ROOT/'public'/row['en'].lstrip('/')).read_text()))
class H(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',CSP);self.send_header('Referrer-Policy','no-referrer');super().end_headers()
 def do_GET(self):
  if self.path=='/feed/utc-clock':
   data=json.dumps({'epochMs':sample}).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  if self.path.startswith('/watch/live?'):self.path='/universe/live-guide.html'
  elif self.path.startswith('/watch/tv?'):self.path='/universe/tv-mode.html'
  return super().do_GET()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(ROOT/'public')));Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_port}'
try:
 with sync_playwright() as p:
  opts={'executable_path':os.getenv('CHROMIUM','/tmp/chromium'),'args':['--no-sandbox','--disable-dev-shm-usage']}
  if remote and os.environ.get('HTTPS_PROXY'):opts['proxy']={'server':os.environ['HTTPS_PROXY'],'bypass':'127.0.0.1,localhost'}
  b=p.chromium.launch(**opts)
  for pack in pairs:
   first,second=pack['programs']
   for width in [390,1440]:
    sample=epoch+7500
    page=b.new_page(viewport={'width':width,'height':844},is_mobile=width<500,has_touch=width<500,ignore_https_errors=remote)
    req=[];res=[];errors=[];blocked=[];page.on('request',lambda r:req.append((r.url,r.headers)) if not r.url.startswith(origin) else None);page.on('response',lambda r:res.append((r.url,r.status)) if not r.url.startswith(origin) else None);page.on('pageerror',lambda e:errors.append(str(e)))
    if not remote:
     def block_external(route):
      blocked.append(route.request.url);route.abort()
     page.route(re.compile(r'^https://'),block_external)
    page.goto(origin+('/watch/live' if width<500 else '/watch/tv')+'?channel='+pack['id'])
    expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized')
    expect(page.locator('#screen-title')).to_have_text(first['title'])
    assert len(req)==0
    v=page.locator('video')
    assert v.evaluate('v=>v.paused&&!v.hasAttribute("src")')
    page.locator('#join-channel').click()
    if remote:
     expect(page.locator('#channel-status')).to_contain_text('Playing scheduled video',timeout=45000)
     page.wait_for_function("()=>{const v=document.querySelector('video');return v.currentTime>=7&&v.currentTime<30&&!v.paused&&!v.seeking&&v.webkitAudioDecodedByteCount>0&&v.textTracks[0]?.cues?.length==="+str(first['count'])+"}",timeout=25000)
     assert v.evaluate('v=>!v.muted&&v.volume===1&&v.videoHeight>=1080&&v.textTracks[0].mode==="showing"'),v.evaluate('v=>({muted:v.muted,volume:v.volume,h:v.videoHeight,mode:v.textTracks[0].mode,cc:document.querySelector("#channel-captions").value})')
     page.wait_for_timeout(2400);sample=epoch+first['ms']+7500
     page.evaluate("()=>document.dispatchEvent(new Event('visibilitychange'))")
     expect(page.locator('#screen-title')).to_have_text(second['title'],timeout=10000)
     page.wait_for_function("()=>{const v=document.querySelector('video');return v.currentSrc==="+json.dumps(second['src'])+"&&v.currentTime>=7&&v.currentTime<35&&!v.paused&&!v.seeking&&v.webkitAudioDecodedByteCount>0&&v.textTracks[0]?.cues?.length==="+str(second['count'])+"}",timeout=45000)
     assert v.evaluate('v=>!v.muted&&v.volume===1&&v.videoHeight>=1080&&v.textTracks[0].mode==="showing"'),v.evaluate('v=>({muted:v.muted,volume:v.volume,h:v.videoHeight,mode:v.textTracks[0].mode,cc:document.querySelector("#channel-captions").value})')
     assert len(set(u for u,status in res if status==206))>=2,res
     v.evaluate('v=>v.pause()')
    else:
     expect(page.locator('#channel-status')).to_contain_text('could not',timeout=30000)
    expect(page.locator('#join-channel')).to_have_text('Join channel')
    assert v.evaluate('v=>v.paused&&!v.hasAttribute("src")')
    assert all('peertube.beeldengeluid.nl/static/webseed/' in u and not h.get('referer') and not h.get('cookie') for u,h in req),req
    if not remote:assert len(set(blocked))==1 and set(blocked)=={u for u,_ in req},blocked
    assert not errors,errors
    print('PASS',pack['id'],width,'verified original speech and captions, server UTC seek and rollover' if remote else 'fail closed without passive external request',flush=True)
    page.close()
  b.close()
finally:srv.shutdown()
