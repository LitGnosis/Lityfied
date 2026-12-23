from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
import json, os
class H(SimpleHTTPRequestHandler):
 def end_headers(self):
  capture=self.path=='/pose-capture/index.html'
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  self.send_header('Permissions-Policy',('camera=(self)' if capture else 'camera=()')+', microphone=(), geolocation=(), payment=()')
  super().end_headers()
root=Path(__file__).resolve().parents[1]/'public'
fixture=os.environ['POSE_FAKE_CAMERA_Y4M']
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)));Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+fixture])
 origin=os.environ.get('POSE_ORIGIN',f'http://127.0.0.1:{server.server_port}')
 for width in [390,1440]:
  page=b.new_page(viewport={'width':width,'height':900},accept_downloads=True)
  req=[];errs=[];page.on('request',lambda r:req.append(r.url));page.on('pageerror',lambda e:errs.append(str(e)))
  response=page.goto(origin+'/pose-capture/index.html');assert 'camera=(self)' in response.headers.get('permissions-policy','');assert 'no-store' in response.headers.get('cache-control','no-store')
  assert page.locator('#start').is_disabled()
  assert page.evaluate("document.getElementById('video').srcObject===null")
  page.locator('#consent').check();assert page.locator('#start').is_disabled();page.locator('#model').set_input_files(os.environ['POSE_MODEL_TASK']);page.wait_for_timeout(500);assert not page.locator('#start').is_disabled();assert not any('/vendor/' in u for u in req);page.locator('#start').click()
  for _ in range(60):
   page.wait_for_timeout(500)
   if not page.locator('#download').is_disabled():break
  assert not page.locator('#download').is_disabled(),page.locator('#status').inner_text()
  page.wait_for_timeout(1800);page.evaluate("window.savedTracks=document.querySelector('#video').srcObject.getTracks()")
  page.locator('#stop').click();assert page.evaluate("window.savedTracks.every(t=>t.readyState==='ended') && document.querySelector('#video').srcObject===null")
  with page.expect_download() as d:page.locator('#download').click()
  payload=json.loads(d.value.path().read_text());assert len(payload['frames'])>=3 and all(len(f['landmarks'])==22 and all(v['index']>=11 for v in f['landmarks']) for f in payload['frames'])
  assert len(req)<=12 and all(url.startswith(origin) for url in req),req
  assert not any('model.task' in url for url in req),req
  assert not errs,errs
  assert page.evaluate("localStorage.length===0 && sessionStorage.length===0")
  page.locator('#clear').click();assert page.locator('#download').is_disabled()
  print('PASS',width,'frames',len(payload['frames']),'camera stopped, no external requests and no face points')
  page.close()
 b.close()
