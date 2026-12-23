from pathlib import Path
from urllib.parse import urlsplit
from functools import partial
from playwright.sync_api import sync_playwright
import tempfile,http.server,threading,json,os
D=Path(__file__).resolve().parent.parent
BASE=Path(os.environ.get('LITY_BASE','/tmp/lity-ai-phase2'))/'public'
CSP="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
AI_CSP="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
class Overlay(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def translate_path(self,path):
  p=urlsplit(path).path
  if p.startswith('/creator-lab/commercial-workflow'):return str(D/'public'/p.lstrip('/'))
  if p in ['/ai-studio','/ai-studio/']:return str(BASE/'ai-studio/index.html')
  return super().translate_path(path)
 def end_headers(self):
  p=urlsplit(self.path).path
  if p.startswith('/creator-lab/commercial-workflow'):self.send_header('Content-Security-Policy',CSP);self.send_header('Cache-Control','no-store')
  if p.startswith('/ai-studio'):self.send_header('Content-Security-Policy',AI_CSP)
  super().end_headers()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Overlay,directory=str(BASE)))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
url=base+'/creator-lab/commercial-workflow.html'
samples={'en':['Brand','Start today.','See the real catalog.','Learn more.'],'es':['Marca','Empieza hoy.','Consulta el catálogo.','Más información.'],'pt':['Marca','Comece hoje.','Confira o catálogo.','Saiba mais.'],'fr':['Marque','Commencez aujourd’hui.','Consultez le catalogue.','En savoir plus.'],'hi':['प्रकाश','आज से शुरू करें।','जानकारी देखें।','और जानें।'],'ar':['نور','ابدأ اليوم.','اطّلع على العرض.','اعرف المزيد.']}
def init(page):
 issues=[];requests=[]
 page.on('pageerror',lambda x:issues.append(str(x)))
 page.on('console',lambda m:issues.append(m.text) if m.type=='error' and ('Content Security Policy' in m.text or 'violat' in m.text) else None)
 page.on('request',lambda r:requests.append(r.url))
 page.on('dialog',lambda x:x.accept())
 resp=page.goto(url);assert resp.headers['content-security-policy']==CSP
 page.locator('#language option').last.wait_for(state='attached')
 return issues,requests
def create(page,lang):
 page.locator('#language').select_option(lang)
 values=samples[lang]
 for field,v in zip(['brand','hook','offer','cta'],values):page.locator('#'+field).fill(v)
 page.locator('#aspect').select_option('9:16' if lang=='ar' else '16:9')
 page.locator('#style').select_option('warm')
 page.locator('#build').click();assert page.locator('#result').is_visible()
 assert page.locator('.shot').count()==5 and '30 / 30' in page.locator('#runtime').inner_text()
 assert not page.locator('#json').is_disabled()
 assert page.locator('html').get_attribute('dir')==('rtl' if lang=='ar' else 'ltr')
 assert page.locator('html').get_attribute('lang')==lang
 assert page.locator('.shot textarea').nth(0).input_value()==values[1]
 assert page.locator('.shot').nth(2).locator('textarea').nth(0).input_value()==values[2]
 assert page.locator('.shot').nth(4).locator('textarea').nth(0).input_value()==values[3]
 assert page.evaluate('localStorage.length===0&&sessionStorage.length===0')
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
def check(issues,requests):
 assert not issues,issues;assert all(v.startswith(base+'/') or v.startswith('blob:') for v in requests),requests
 assert all('/api/' not in v for v in requests),requests
with tempfile.TemporaryDirectory() as scratch,sync_playwright() as p:
 exe=os.environ.get('CHROMIUM','/tmp/lityfied-release-20261222/chromium')
 b=p.chromium.launch(executable_path=exe,args=['--no-sandbox','--disable-gpu','--renderer-process-limit=2'])
 desk=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
 issues,requests=init(desk)
 for lang in samples:create(desk,lang)
 # Duration validation and edit, then exact TXT/JSON downloads.
 desk.locator('.shot input[type=number]').nth(0).fill('4');assert desk.locator('#json').is_disabled()
 desk.locator('.shot input[type=number]').nth(1).fill('6');assert not desk.locator('#json').is_disabled()
 desk.locator('.shot textarea').nth(0).fill('ابدأ الآن.');assert not desk.locator('#json').is_disabled()
 with desk.expect_download() as download:desk.locator('#txt').click()
 txt=Path(scratch)/'commercial.txt';download.value.save_as(txt);s=txt.read_text();assert 'ابدأ الآن.' in s and '00:00–00:04' in s
 with desk.expect_download() as download:desk.locator('#json').click()
 f=Path(scratch)/'commercial.json';download.value.save_as(f);j=json.loads(f.read_text());assert j['shape']=='9:16' and sum(x['seconds'] for x in j['scenes'])==30 and j['scenes'][0]['caption']=='ابدأ الآن.'
 check(issues,requests)
 desk.close()
 mobile=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True)
 issues,requests=init(mobile);create(mobile,'ar');mobile.locator('#brand').fill('علامة');assert mobile.locator('#json').is_disabled()
 mobile.locator('#build').click();assert not mobile.locator('#json').is_disabled();check(issues,requests);mobile.close()
 # Verify the file opens in the actual current animation editor through its public entry page.
 page=b.new_page(viewport={'width':1280,'height':800});page.on('dialog',lambda x:x.accept());page.goto(base+'/ai-studio?tool=animation')
 panel=page.locator('#panel-animation');panel.get_by_label('Import local animation project').wait_for()
 panel.get_by_label('Import local animation project').set_input_files(str(f))
 page.wait_for_function("document.querySelector('#panel-animation [role=status]').textContent==='Project imported. Confirm media rights before exporting.'")
 assert panel.get_by_label('Aspect ratio').input_value()=='9:16'
 assert panel.get_by_label('Caption (optional)').nth(0).input_value()=='ابدأ الآن.'
 assert panel.get_by_label('Seconds',exact=True).nth(0).input_value()=='4'
 assert panel.get_by_label('Seconds',exact=True).nth(1).input_value()=='6'
 assert sum(int(x) for x in panel.get_by_label('Seconds',exact=True).evaluate_all('(nodes)=>nodes.map(n=>n.value)'))==30
 print('PASS: six desktop languages, mobile Arabic RTL/no overflow, 30-second validation, exact Unicode edits, TXT+JSON downloads, no external requests or storage, actual /ai-studio import succeeds.',flush=True)
 b.close()
server.shutdown()
