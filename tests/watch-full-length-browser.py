"""Chromium smoke on actual Watch static app, exact route guard, real approved video
attempt, no external source except approved NASA silent media after explicit click."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,threading,subprocess,json,re,hashlib
root=Path(__file__).resolve().parents[1]/'public'
repo=root.parent
class H(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory=str(root),**kw)
 def do_GET(self):
  path=self.path.split('?')[0]
  if path in ['/api/watch/live/guide','/feed/utc-clock']:
   command="import {buildGuide} from './lib/lityfied-watch-guide.mjs'; console.log(JSON.stringify(buildGuide()))" if 'guide' in path else 'console.log(JSON.stringify({epochMs:Date.now()}))'
   body=subprocess.check_output(['node','--input-type=module','-e',command],cwd=repo)
   self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();
   try:self.wfile.write(body)
   except BrokenPipeError:pass
   return
  self.path={'/watch':'/universe/tv.html','/watch/open-catalog':'/universe/open-catalog.html','/watch/live':'/universe/live-guide.html','/watch/tv':'/universe/tv-mode.html'}.get(path,self.path)
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self' 'unsafe-inline';img-src 'self' data:;connect-src 'self';media-src 'self' https://assets.science.nasa.gov https://litgnosis.com;worker-src 'none';frame-src 'none';base-uri 'none';form-action 'none'")
  super().end_headers()
 def log_message(self,*args):pass
http=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=http.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{http.server_address[1]}'
with sync_playwright() as p:
 args=['--no-sandbox','--mute-audio']
 proxy=os.environ.get('HTTPS_PROXY')
 if proxy:args+=['--proxy-server='+proxy,'--proxy-bypass-list=127.0.0.1;localhost','--ignore-certificate-errors']
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=args)
 for mobile in [False,True]:
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile,ignore_https_errors=True)
  page=c.new_page();errors=[];requests=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
  media=os.environ.get('NASA_QA_MOON_FILE')
  if media:
   # Exact reviewed NASA source bytes previously fetched from its official URL.
   # This is real media decoding, not a synthetic clip or fake metadata.
   file=Path(media);size=file.stat().st_size;assert size==76207487
   with file.open('rb') as fh:assert hashlib.file_digest(fh,'sha256').hexdigest()=='1fc305243e68114d03ea117df616dc37c1eb02c53770d7544345c97e6408577f'
   def real_response(route):
    header=route.request.headers.get('range','');m=re.match(r'bytes=(\d+)-(\d*)$',header);start=int(m.group(1)) if m else 0;end=min(size-1,int(m.group(2)) if m and m.group(2) else size-1)
    if m:end=min(end,start+4*1024*1024-1)
    with file.open('rb') as f:f.seek(start);body=f.read(end-start+1)
    headers={'Content-Type':'video/webm','Access-Control-Allow-Origin':'*','Accept-Ranges':'bytes','Content-Length':str(len(body))}
    if m:headers['Content-Range']=f'bytes {start}-{end}/{size}'
    route.fulfill(status=206 if m else 200,headers=headers,body=body)
   page.route('https://assets.science.nasa.gov/**/MoonCosmicCycles_NoAudioH264.webm',real_response)
  else:
   # CI stays deterministic/offline. Confirm reviewed exact source request then explicit failure.
   page.route('https://assets.science.nasa.gov/**/MoonCosmicCycles_NoAudioH264.webm',lambda r:r.abort())
  page.goto(origin+'/watch');expect(page.locator('.wah-slide')).to_have_count(3);expect(page.locator('.wr-card')).to_have_count(3)
  assert sorted(page.locator('#space-visuals button[data-watch-app-play]').evaluate_all('els=>els.map(e=>e.dataset.watchAppPlay)'))==['cosmic-cycles-big-bang','cosmic-cycles-moon','cosmic-cycles-sun']
  assert all(r.startswith(origin) for r in requests),requests
  assert not page.locator('video[src]').count()
  assert page.locator('[data-tv-slug]').count()==3
  click=lambda l:l.tap() if mobile else l.click()
  click(page.get_by_role('button',name='Search',exact=True));page.fill('#watch-app-query','Moon');expect(page.locator('.watch-app-matches li')).to_have_count(1)
  assert 'Moon' in page.locator('.watch-app-matches').inner_text();click(page.get_by_role('button',name='Close',exact=True))
  click(page.locator('.wr-discovery-details summary'));click(page.get_by_role('button',name='The Moon',exact=True));expect(page.locator('.wr-shelf').first.locator('.wr-card')).to_have_count(1)
  moon='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014320/MoonCosmicCycles_NoAudioH264.webm'
  play=page.locator('#space-visuals button[data-watch-app-play]');play.evaluate('e=>e.scrollIntoView({block:"center"})')
  with page.expect_request(moon,timeout=12000) as requested:
   click(play)
  assert requested.value.url==moon
  expect(page.locator('#watch-app-theater')).to_have_attribute('open','')
  page.wait_for_function("()=>document.querySelector('#lityfied-tv-player').getAttribute('src')!==null || document.querySelector('#lityfied-tv-status').textContent.includes('unavailable')")
  assert moon in requests,requests
  if media:
   expect(page.locator('#lityfied-tv-quality-readout')).to_contain_text('1080p',timeout=40000)
   page.wait_for_function("()=>{const v=document.querySelector('#lityfied-tv-player');return v.currentTime>0.5&&v.readyState>=2}",timeout=25000)
   info=page.locator('#lityfied-tv-player').evaluate('v=>({duration:v.duration,width:v.videoWidth,height:v.videoHeight,paused:v.paused,muted:v.muted,currentTime:v.currentTime})')
   assert abs(info['duration']-618.133)<1 and info['width']==1920 and info['height']==1080 and info['muted'] and not info['paused']
   music=page.locator('#lityfied-tv .visual-soundtrack');expect(music).to_be_visible()
   expect(music).to_contain_text('Clair de Lune')
   if music.get_by_role('button',name='Play music',exact=True).is_visible():music.get_by_role('button',name='Play music',exact=True).click()
   page.wait_for_function("()=>{const a=document.querySelector('#lityfied-tv .visual-soundtrack audio');return a&&a.currentTime>0.2&&!a.paused}",timeout=12000)
   assert music.locator('audio').get_attribute('src')=='/universe/space-visuals/moon.mp3'
   music.get_by_role('button',name='Turn off music').click();assert music.locator('audio').evaluate('a=>a.paused')
   outcome='exact captured source bytes played with credited Clair de Lune and mute control '+str(info)
  else:
   expect(page.locator('#lityfied-tv-status')).to_contain_text('temporarily unavailable',timeout=20000)
   assert page.locator('#lityfied-tv-player').get_attribute('src') is None
   expect(page.locator('#lityfied-tv-retry')).to_be_visible()
   outcome='reviewed source request deliberately blocked; fail-closed (no media decoding claimed)'
  click(page.locator('.watch-theater-close'));expect(page.locator('#watch-app-theater')).not_to_have_attribute('open','');page.wait_for_timeout(200);assert page.locator('#lityfied-tv-player').get_attribute('src') is None
  assert page.locator('#lityfied-tv .visual-soundtrack audio').get_attribute('src') is None
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  page.screenshot(path=f'/tmp/full-length-watch-{mobile}.png',full_page=True)
  assert not errors,errors
  assert all(r.startswith(origin) or r.startswith('https://assets.science.nasa.gov/') for r in requests),requests
  page.goto(origin+'/watch/live');expect(page.locator('#screen-title')).to_contain_text('Cosmic Cycles');assert page.locator('#channel-prime').count()==0;assert page.locator('.guide-card').count()==6 and page.locator('.guide-card > button:first-child').evaluate_all('(buttons)=>buttons.map(b=>b.id)')==['channel-space','channel-interviews','channel-intelligence','channel-culture','channel-cosmos','channel-life'];assert 'Not broadcasting' not in page.locator('.guide-card').first.inner_text();assert page.locator('.future-lanes').count()==0
  page.goto(origin+'/watch/open-catalog');expect(page.locator('.title-card')).to_have_count(3);expect(page.get_by_role('button',name='Play with music:',exact=False)).to_have_count(3)
  print('PASS',mobile,outcome,flush=True);c.close()
 b.close()
http.shutdown()
