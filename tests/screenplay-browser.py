from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import tempfile, os, json, threading
root=Path(__file__).resolve().parents[1]/'public'
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(root),**kwargs)
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';connect-src 'none';worker-src 'none';frame-src 'none';frame-ancestors 'none';form-action 'none';base-uri 'none'")
  super().end_headers()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_address[1]}'
raw=''.join(f'INT. SCENE {i} - DAY\r\n'+('A lantern. مرحبا بالعالم नमस्ते दुनिया Hola. '*180)+'\r\n' for i in range(24))
with tempfile.TemporaryDirectory() as td, sync_playwright() as p:
 src=Path(td)/'sample.fountain';src.write_bytes(raw.encode())
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/lityfied-release-20261222/chromium'),headless=True,args=['--no-sandbox'])
 for min,view in [(30,{'width':1280,'height':800}),(120,{'width':390,'height':844})]:
  context=browser.new_context(viewport=view,is_mobile=min==120,has_touch=min==120,accept_downloads=True)
  page=context.new_page(); errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  page.goto(origin+'/creator-lab/screenplay.html');page.locator('#file').set_input_files(str(src))
  expect(page.locator('#status')).to_contain_text('Imported');page.select_option('#duration',str(min));page.select_option('#language','ar');page.select_option('#style','Anime');page.click('#prepare');expect(page.locator('#status')).to_contain_text('No footage')
  assert page.locator('#plan>details').count()==min//15
  assert page.locator('#plan .shot-list').count()==0
  page.locator('#plan>details>summary').first.click();page.locator('#plan .scene>summary').first.click();id=page.get_by_label('Scene ID (unique file-safe identifier)').first;id.fill('opening-scene');id.press('Tab');expect(page.locator('#status')).to_contain_text('updated')
  page.locator('.shot-list button').first.click();page.fill('#cameraAngle','Wide');page.fill('#characterIds','hero, guide');page.fill('#dialogueText','مرحبا');page.fill('#emotionTag','Hopeful');page.fill('#sfxCue','Wind');page.click('#applyShot');expect(page.locator('#status')).to_contain_text('updated locally')
  with page.expect_download() as d:page.click('#export')
  data=json.loads(d.value.path().read_text());assert data['source']==raw and data['targetSeconds']==min*60 and data['language']=='ar';assert data['scenes'][0]['id']=='opening-scene';assert data['acts'][0]['sceneIds'][0]=='opening-scene';assert data['scenes'][0]['shotSlots'][0]['id']=='opening-scene-slot-1'
  assert data['scenes'][0]['shotSlots'][0]['dialogueText']=='مرحبا' and data['scenes'][0]['shotSlots'][0]['characterIds']==['hero','guide'];assert data['scenes'][0]['shotSlots'][0]['visualStyle']=='Anime'
  slots=[slot for scene in data['scenes'] for slot in scene['shotSlots']];t=0
  for slot in slots:assert slot['startSeconds']==t and 5<=slot['durationSeconds']<=8;t+=slot['durationSeconds']
  assert t==min*60 and ''.join(s['source'] for s in data['scenes'])==raw
  with page.expect_download() as d:page.click('#source')
  assert d.value.path().read_bytes()==src.read_bytes()
  assert page.locator('body').evaluate('(e)=>e.scrollWidth<=document.documentElement.clientWidth') and not errors and all(u.startswith(origin) for u in requests)
  print(min,'minutes',len(slots),'actual slots; exact CRLF source/download; mobile='+str(min==120),'manifest bytes',len(json.dumps(data)))
  context.close()
 browser.close()
server.shutdown()
