import os,threading,http.server,tempfile,json
from pathlib import Path
from functools import partial
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  target={'/creator-lab':'/creator-lab/landing.html','/creator-lab/editor':'/creator-lab/editor/index.html'}.get(self.path)
  if target:self.send_response(302);self.send_header('Location',target);self.end_headers();return
  super().do_GET()
 def end_headers(self):
  if self.path.startswith('/creator-lab/story-director.html'):
   self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; worker-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(ROOT/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
with tempfile.TemporaryDirectory() as folder,sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu'])
 for mobile in [False,True]:
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile,accept_downloads=True,permissions=['clipboard-read','clipboard-write'])
  page=c.new_page();outside=[];errors=[]
  page.on('request',lambda r:outside.append(r.url) if not r.url.startswith((origin,'blob:'+origin)) else None);page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(origin+'/creator-lab');page.get_by_role('link',name='Story Director · Micro-drama',exact=False).click()
  expect(page.get_by_role('heading',name='Every scene. One consistent story.')).to_be_visible()
  page.locator('#sample').click();expect(page.locator('#summary')).to_contain_text('30 seconds planned')
  page.get_by_label('Project title').fill('The Price of Yes QA');page.get_by_label('Wardrobe lock').first.fill('Charcoal blazer, pearl earrings')
  page.get_by_role('button',name='Move shot 2 up').click();page.get_by_role('button',name='Copy shot 2 prompt').click();expect(page.locator('#status')).to_contain_text('copied')
  assert 'pearl earrings' in page.evaluate('navigator.clipboard.readText()')
  page.locator('#save-wan').click();expect(page.locator('#status')).to_contain_text('Confirm')
  page.locator('#rights').check()
  files={}
  for selector in ['#save','#save-prompts','#save-srt','#save-wan']:
   with page.expect_download() as event:page.locator(selector).click()
   path=Path(folder)/(('mobile-' if mobile else 'desktop-')+event.value.suggested_filename);event.value.save_as(path);files[selector]=path
  proj=json.loads(files['#save'].read_text());assert proj['shots'][0]['id']=='s2' and proj['cast'][0]['wardrobe'].endswith('pearl earrings')
  assert len(files['#save-prompts'].read_text().splitlines())==6
  assert '00:00:15,000 --> 00:00:20,000' in files['#save-srt'].read_text()
  pack=json.loads(files['#save-wan'].read_text());assert pack['hostedGeneration'] is False and len(pack['shots'])==6
  page.locator('#blank').click();expect(page.locator('#summary')).to_contain_text('1 shots')
  page.locator('#import').set_input_files(str(files['#save']));expect(page.get_by_label('Project title')).to_have_value('The Price of Yes QA')
  page.get_by_role('button',name='Remove cast 2').click();expect(page.locator('#summary')).to_contain_text('1 cast members')
  page.get_by_role('button',name='Remove shot 6').click();page.locator('#add-shot').click();expect(page.locator('#summary')).to_contain_text('6 shots')
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');assert not errors,errors;assert not outside,outside
  page.screenshot(path=f'/tmp/story-director-{mobile}.png',full_page=True)
  page.get_by_role('link',name='Open free shared Wan demo ↗').click();expect(page.locator('h1')).to_have_text('Make an image move.');page.go_back()
  page.get_by_role('link',name='Import rendered clips into Cut ↗').click();expect(page.locator('h1')).to_have_text('Lityfied Cut')
  print('PASS',mobile,'entry, editing, continuity, reordered shots, 4 exports, restored project, cast deletion, Wan and Cut links')
  c.close()
 b.close()
server.shutdown()
