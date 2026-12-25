"""Private fixture provider verifies user consent, exact routes, decoded MP4, and cleanup.
No actual provider calls or quota usage in automated CI. Actual free provider test is separate."""
import os,threading,http.server,tempfile,subprocess,json
from pathlib import Path
from functools import partial
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]/'public'
host='https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space'
hash='a'*64;job='b'*32;upload='/tmp/gradio/'+hash+'/reference.webp'
video=host+'/gradio_api/file=/tmp/gradio/'+hash+'/shot.mp4'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';img-src 'self' blob:;media-src blob:;connect-src "+host+";worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'")
  super().end_headers()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)));threading.Thread(target=srv.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{srv.server_port}'
with tempfile.TemporaryDirectory() as t,sync_playwright() as p:
 clip=Path(t)/'test.mp4';subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','color=c=darkgoldenrod:s=320x180:r=15:d=2','-c:v','libx264','-pix_fmt','yuv420p','-an',str(clip)],check=True);source=clip.read_bytes()
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
 for mobile in (False,True):
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844},is_mobile=mobile,has_touch=mobile,accept_downloads=True);q=c.new_page();calls=[];errors=[];outside=[]
  q.on('pageerror',lambda e:errors.append(str(e)))
  q.on('request',lambda r:outside.append(r.url) if not r.url.startswith((origin,'blob:'+origin)) else None)
  def respond(r):
   req=r.request;headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'content-type'}
   if req.method=='OPTIONS':r.fulfill(status=204,headers=headers);return
   calls.append((req.method,req.url));assert 'cookie' not in req.headers
   if req.url.endswith('/upload'):r.fulfill(status=200,headers={**headers,'Content-Type':'application/json'},body=json.dumps([upload]))
   elif req.url.endswith('/call/generate_video'):
    payload=req.post_data_json['data'];assert payload[1]=='Fictional character turns her head' and payload[4]==3.5
    r.fulfill(status=200,headers={**headers,'Content-Type':'application/json'},body=json.dumps({'event_id':job}))
   elif req.url.endswith(job):
    body='event: heartbeat\ndata: null\n\nevent: complete\ndata: '+json.dumps([{'url':video},2718])+'\n\n'
    r.fulfill(status=200,headers={**headers,'Content-Type':'text/event-stream'},body=body)
   elif req.url==video:r.fulfill(status=200,headers={**headers,'Content-Type':'video/mp4'},body=source)
   else:raise AssertionError(req.url)
  q.route(host+'/**',respond)
  q.goto(origin+'/creator-lab/wan-demo.html');expect(q.locator('#wan-image')).to_be_enabled();q.locator('#wan-image').set_input_files(str(root/'universe/studio-front/stream-after-dark-friday.webp'))
  expect(q.locator('#wan-image-info')).to_contain_text('local preview');q.locator('#wan-prompt').fill('Fictional character turns her head')
  q.locator('#wan-generate').click();assert not calls and not outside
  q.locator('#wan-consent').check();q.locator('#wan-generate').click();expect(q.locator('#result')).to_be_visible(timeout=15000);expect(q.locator('#wan-details')).to_contain_text('320 × 180')
  q.locator('#wan-video').evaluate('v=>v.play()');q.wait_for_function("()=>document.querySelector('#wan-video').currentTime>.1")
  with q.expect_download() as d:q.locator('#wan-download').click()
  output=Path(t)/('download-mobile.mp4' if mobile else 'download-desktop.mp4');d.value.save_as(output);assert output.read_bytes()==source
  assert len(calls)==4 and all(u.startswith(host) for u in outside)
  q.locator('#wan-clear').click();expect(q.locator('#result')).to_be_hidden();assert not q.locator('#wan-video').get_attribute('src')
  assert not errors,errors;assert q.evaluate('localStorage.length===0&&sessionStorage.length===0&&!document.cookie')
  print('PASS',mobile,'explicit consent, no passive egress, exact 4 provider requests, decoded video, byte-exact download, local cleanup (provider fixture only)')
  c.close()
 b.close()
srv.shutdown()
