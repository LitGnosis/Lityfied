"""Actual browser file selection and local manifest, never mounts untrusted code."""
from pathlib import Path
from functools import partial
from threading import Thread
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright,expect
import os,io,zipfile,json,hashlib
root=Path(__file__).resolve().parents[1]/'public'
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  self.send_header('Referrer-Policy','no-referrer');self.send_header('Cache-Control','no-store');super().end_headers()
def package(entries):
 b=io.BytesIO()
 with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
  for n,data in entries:z.writestr(n,data)
 return b.getvalue()
html='<!doctype html><html><body><script>window.untrusted=true;document.body.innerHTML="executed";fetch("https://example.com/blocked");localStorage.setItem("bad","bad");document.cookie="bad=1";parent.postMessage("BAD","*")</script><iframe src="https://example.com/blocked"></iframe></body></html>'
archive=package([('index.html',html),('game.wasm',b'\x00asm\x01\0\0\0'),('game.js','window.bad="bad"')]);bad=package([('index.html',html),('../bad.js','bad')]);wrong=package([('index.html',html),('game.wasm','not wasm')]);bomb=package([('index.html',html),('huge.txt','a'*60000)])
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));Thread(target=srv.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{srv.server_port}'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 for mobile in [False,True]:
  ctx=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844},is_mobile=mobile,has_touch=mobile,accept_downloads=True);page=ctx.new_page();outside=[];errors=[];requests=[]
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') or r.request.url.startswith('blob:') else (outside.append(r.request.url),r.abort()));page.on('request',lambda r:requests.append((r.method,r.url)));page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base+'/universe/arcade-submit/index.html');page.locator('#title').fill('ZIP fixture');page.locator('#creator').fill('Independent test creator');expect(page.locator('#download')).to_be_disabled()
  for name,data,message in [('bad.zip',bad,'Unsafe'),('wrong.zip',wrong,'Asset signature'),('bomb.zip',bomb,'oversized')]:
   page.locator('#zip').set_input_files({'name':name,'mimeType':'application/zip','buffer':data});expect(page.locator('#status')).to_contain_text(message);expect(page.locator('#download')).to_be_disabled()
  page.locator('#zip').set_input_files({'name':'game.zip','mimeType':'application/zip','buffer':archive});expect(page.locator('#status')).to_contain_text('preflight passed');expect(page.locator('#download')).to_be_disabled();page.locator('#rights').check();expect(page.locator('#download')).to_be_enabled()
  with page.expect_download() as download:page.locator('#download').click()
  brief=json.loads(Path(download.value.path()).read_text()); assert brief['status']=='local-review-not-submitted' and brief['declaredRights'];pack=brief['package'];assert pack['sha256']==hashlib.sha256(archive).hexdigest() and pack['execution'] is False and pack['uploaded'] is False and pack['published'] is False;assert pack['files'][1]['mime']=='application/wasm';assert pack['flags']['externalReferenceFiles']==pack['flags']['networkOrStorageCodeFiles']==1
  assert page.evaluate('window.untrusted===undefined && window.bad===undefined && localStorage.length===0 && sessionStorage.length===0 && document.cookie==="" && document.querySelectorAll("iframe").length===0')
  assert all(method=='GET' for method,_ in requests) and not outside and not errors,(requests,outside,errors)
  page.locator('#reset').click();expect(page.locator('#download')).to_be_disabled();expect(page.locator('#status')).to_have_text('No file selected.');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');ctx.close();print(('mobile' if mobile else 'desktop')+' PASS ZIP static validation, hostile package not executed, local manifest SHA/CRC/MIME, rights gate, reset, no network writes or outside requests')
 browser.close()
srv.shutdown()
