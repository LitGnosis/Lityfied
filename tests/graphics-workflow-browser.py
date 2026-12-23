from pathlib import Path
from urllib.parse import urlsplit
from functools import partial
from playwright.sync_api import sync_playwright,expect
from PIL import Image,ImageDraw
import tempfile,http.server,threading,os,re
from contextlib import nullcontext
D=Path(__file__).resolve().parent.parent
BASE=Path(os.environ.get('LITY_BASE','/tmp/lity-ai-phase2'))/'public'
CSP="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'none'; worker-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
class Overlay(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  p=urlsplit(path).path
  if p.startswith('/creator-lab/graphics-workflow'):return str(D/'public'/p.lstrip('/'))
  return super().translate_path(path)
 def end_headers(self):
  if urlsplit(self.path).path.startswith('/creator-lab/graphics-workflow'):self.send_header('Content-Security-Policy',CSP)
  super().end_headers()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Overlay,directory=str(BASE)))
threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}';url=base+'/creator-lab/graphics-workflow.html'
def open_page(page):
 issues=[];requests=[]
 page.on('pageerror',lambda x:issues.append(str(x)))
 page.on('console',lambda m:issues.append(m.text) if m.type=='error' and ('Content Security Policy' in m.text or 'violat' in m.text) else None)
 page.on('request',lambda r:requests.append(r.url))
 page.on('dialog',lambda d:d.accept())
 response=page.goto(url);assert response.headers['content-security-policy']==CSP
 expect(page.locator("#status")).to_contain_text("Preview ready")
 assert page.locator('#download').is_disabled()
 return issues,requests
def settled(page):expect(page.locator("#status")).to_have_text(re.compile("^(Preview ready|Extra-large export)"))
def save(page,path,dims):
 page.locator('#rights').check();assert not page.locator('#download').is_disabled(),page.locator('#status').inner_text()
 with page.expect_download() as dl:page.locator('#download').click()
 dl.value.save_as(path)
 im=Image.open(path);im.verify();im=Image.open(path)
 assert im.size==dims,(im.size,dims)
 assert im.getbbox() is not None
 assert 'No added watermark' in page.locator('#status').inner_text()
 return im
def audit(page,issues,requests):
 assert not issues,issues
 assert all(x.startswith(base+'/') or x.startswith('blob:') for x in requests),requests
 assert all('/api/' not in x for x in requests),requests
 assert page.evaluate('localStorage.length===0&&sessionStorage.length===0')
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
with (nullcontext(os.environ["GRAPHICS_QA_DIR"]) if "GRAPHICS_QA_DIR" in os.environ else tempfile.TemporaryDirectory()) as scratch,sync_playwright() as p:
 t=Path(scratch);t.mkdir(parents=True,exist_ok=True);im=Image.new('RGB',(1200,800),'#456870');d=ImageDraw.Draw(im);d.rectangle((0,0,450,800),fill='#b26b24');d.ellipse((600,150,1040,640),fill='#e1c76a');im.save(t/'photo.png')
 logo=Image.new('RGBA',(160,160),(0,0,0,0));d=ImageDraw.Draw(logo);d.ellipse((12,12,148,148),fill='#efb966',outline='#413050',width=12);logo.save(t/'logo.png')
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/lityfied-release-20261222/chromium'),args=['--no-sandbox','--disable-gpu','--renderer-process-limit=2'])
 page=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True);errors,requests=open_page(page)
 page.locator('#photo').set_input_files(str(t/'photo.png'));expect(page.locator("#image-info")).to_contain_text("photo.png")
 page.locator('#logo').set_input_files(str(t/'logo.png'));expect(page.locator("#image-info")).to_contain_text("logo.png")
 page.locator('#title').fill('A real product.\nA stronger story.');page.locator('#subtitle').fill('What you create, you control.');page.locator('#brand').fill('ORIGINAL STUDIO')
 page.locator('#layout').select_option('brand');page.locator('#quality').select_option('high');page.locator('#x').press('End');settled(page)
 out=t/'brand.png';a=save(page,out,(2560,1440));print('Desktop native 2560×1440',out.stat().st_size,'bytes',flush=True)
 page.locator('#layout').select_option('poster');page.locator('#aspect').select_option('2:3');page.locator('#quality').select_option('base');page.locator('#fit').select_option('contain');settled(page)
 out=t/'poster.png';save(page,out,(1440,2160));print('Desktop native poster 1440×2160',out.stat().st_size,'bytes',flush=True)
 page.locator('#title').fill('');expect(page.locator("#status")).to_contain_text("Enter a title");assert page.locator('#download').is_disabled()
 audit(page,errors,requests);page.close()
 mobile=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2,accept_downloads=True);errors,requests=open_page(mobile)
 mobile.locator('#title').fill('نص عربي واضح');mobile.locator('#brand').fill('نور');mobile.locator('#subtitle').fill('صمّم ما يعبّر عنك.');mobile.locator('#layout').select_option('poster');mobile.locator('#aspect').select_option('9:16');mobile.locator('#quality').select_option('high');mobile.locator('#direction').select_option('rtl');settled(mobile)
 assert 'Extra-large export is disabled' in mobile.locator('#status').inner_text()
 out=t/'mobile.png';save(mobile,out,(1080,1920));assert 'fallback' in mobile.locator('#status').inner_text()
 print('Mobile native fallback 1080×1920',out.stat().st_size,'bytes',flush=True)
 audit(mobile,errors,requests);b.close()
 print('PASS: actual native PNG exports, imported photo/logo, native 1440p and portrait; RTL/mobile fallback, strict CSP, no external requests/storage, no overflow, rights gate and invalid text rejection.',flush=True)
server.shutdown()
