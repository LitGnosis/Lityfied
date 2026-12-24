from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from PIL import Image
from tempfile import TemporaryDirectory
import threading, json, os, zipfile, io
root=Path(__file__).resolve().parents[1]/'public'
base=Path(os.environ.get('LITY_BASE','/workspace/scratch/1a78500f479c/lityfied-upgrade-dec23/integration/public'))
class Handler(SimpleHTTPRequestHandler):
 def translate_path(self,path):
  rel=path.split('?',1)[0].lstrip('/')
  return str((root/rel) if (root/rel).is_file() else (base/rel))
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';img-src 'self' blob:;connect-src 'none';worker-src 'none';frame-src 'none';frame-ancestors 'none';form-action 'none';base-uri 'none'")
  super().end_headers()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_address[1]}'
with TemporaryDirectory() as td, sync_playwright() as p:
 photo=Path(td)/'photo.png';logo=Path(td)/'logo.png';Image.new('RGB',(800,600),'#4e6384').save(photo);Image.new('RGBA',(160,160),'#daa755').save(logo)
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/lityfied-release-20261222/chromium'),args=['--no-sandbox'])
 for mobile,aspect,size in [(False,'1:1',(1080,1080)),(True,'9:16',(1080,1920))]:
  context=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile,accept_downloads=True);page=context.new_page();errors=[];req=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:req.append(r.url));page.goto(origin+'/creator-lab/carousel-workflow.html')
  page.fill('#brand','LITYFIED');page.fill('#brandPrimary','#D4AF37');page.fill('#brandSecondary','#56367E');page.select_option('#count','7');page.select_option('#aspect',aspect);page.locator('#photo').set_input_files(str(photo));expect(page.locator('#assetInfo')).to_contain_text('photo.png');page.locator('#logo').set_input_files(str(logo));expect(page.locator('#assetInfo')).to_contain_text('logo.png')
  for i in range(7):
   page.select_option('#slide',str(i));page.fill('#title',f'حملة {i+1}' if mobile else f'Campaign {i+1}');page.fill('#body','Your story, your way.');page.fill('#cta','Learn more')
  expect(page.locator('#progress')).to_contain_text('7 / 7');expect(page.locator('#export')).to_be_disabled();page.check('#rights')
  with page.expect_download() as dl:page.click('#export')
  img=Image.open(dl.value.path());assert img.size==size
  assert img.getpixel((size[0]//4,size[1]-2))[:3]==(212,175,55)
  assert img.getpixel((size[0]*3//4,size[1]-2))[:3]==(86,54,126)
  with page.expect_download() as bundle:page.click('#exportAll')
  with zipfile.ZipFile(bundle.value.path()) as z:
   assert len(z.namelist())==7 and z.testzip() is None
   for name in z.namelist():assert Image.open(io.BytesIO(z.read(name))).size==size
  with page.expect_download() as save:page.click('#save')
  pack=Path(td)/('mobile.json' if mobile else 'desktop.json');save.value.save_as(str(pack));data=json.loads(pack.read_text());assert len(data['slides'])==7 and data['logo']['data'] and data['photo']['data'] and data['brandPrimary']=='#D4AF37' and data['brandSecondary']=='#56367E'
  page.reload();page.locator('#restore').set_input_files(str(pack));expect(page.locator('#status')).to_contain_text('restored locally');expect(page.locator('#export')).to_be_disabled();expect(page.locator('#title')).to_have_value(data['slides'][0]['title']);expect(page.locator('#brandPrimary')).to_have_value('#D4AF37');page.select_option('#slide','6');expect(page.locator('#title')).to_have_value(data['slides'][6]['title']);page.check('#rights')
  with page.expect_download() as dl:page.click('#export')
  assert Image.open(dl.value.path()).size==size
  kit=Path(td)/'kit.json';kit.write_text(json.dumps({'schema':'lityfied-brand-kit/v1','name':'Fixture Brand','primary':'#00CC44','secondary':'#DDAAFF'}))
  page.locator('#restore').set_input_files(str(kit));expect(page.locator('#status')).to_contain_text('imported locally');expect(page.locator('#brandPrimary')).to_have_value('#00CC44');expect(page.locator('#brandSecondary')).to_have_value('#DDAAFF');expect(page.locator('#exportAll')).to_be_disabled()
  assert page.locator('body').evaluate('(e)=>e.scrollWidth<=document.documentElement.clientWidth') and not errors and all(u.startswith(origin) for u in req)
  print('PASS', 'mobile RTL' if mobile else 'desktop', size,'7 slides; actual PNG; portable project bytes',pack.stat().st_size,'zero external requests; strict CSP');context.close()
 browser.close()
server.shutdown()
