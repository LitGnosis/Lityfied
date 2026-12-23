"""Actual browser entry point; deterministic public-source search/export, no egress."""
import functools,http.server,os,pathlib,tempfile,threading
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
 def do_GET(self):
  if self.path=='/':
   body=b'<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><main id="lore"></main><script type="module">import {initLore} from "/ai-studio/lore.js";initLore(document.querySelector("#lore"));</script></html>'
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(body);return
  super().do_GET()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as p,tempfile.TemporaryDirectory() as td:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  for width in (390,1440):
   ctx=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True)
   req=[];errors=[]
   def route(r):
    req.append((r.request.method,r.request.url))
    if r.request.method=='GET' and r.request.url.startswith(base):r.continue_()
    else:r.abort()
   ctx.route('**/*',route);page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base,wait_until='networkidle')
   count=len(req)
   page.get_by_role('heading',name='Lore & continuity workspace').wait_for()
   page.get_by_role('searchbox').fill('Cipher-9')
   page.get_by_label('Filter source status').select_option('Published source')
   page.get_by_label('Filter source category').select_option('Character')
   page.get_by_role('button',name='Include Cipher-9',exact=True).click()
   page.get_by_label('Draft scene or continuity notes').fill('Master Sora meets Cipher-9.')
   page.get_by_label('Scene preserves voluntary agency').select_option('pass')
   page.get_by_role('button',name='Review continuity').click()
   assert page.get_by_text('Proposed-canon references present.',exact=False).is_visible()
   assert page.get_by_text('1 referenced source selected.').is_visible()
   with page.expect_download() as info:page.get_by_role('button',name='Download continuity brief').click()
   out=pathlib.Path(td)/f'brief-{width}.md';info.value.save_as(out);text=out.read_text()
   assert 'https://lityfied.com/franchise-encyclopedia/cipher-9.html' in text
   assert 'Master Sora' in text and 'Proposed canon' in text
   assert 'Draft notes' in text
   assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
   assert len(req)==count and all(m=='GET' and u.startswith(base) for m,u in req)
   assert not errors,errors
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   ctx.close();print(f'PASS {width}px: actual initLore root, search filters, selected source, proposed-canon review, Markdown download, no storage or post-load network.')
  browser.close()
finally:server.shutdown()
