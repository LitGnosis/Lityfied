"""Browser acceptance of intentional public music composer retirement and local tools.
Former music generation acceptance test remains in Git history, not executed.
"""
import os,pathlib,http.server,socketserver,threading
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent/'public'
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def do_GET(self):
  if self.path.startswith('/workspace'):self.path='/creator-lab/index.html'
  elif self.path.startswith('/ai-studio?'):self.path='/ai-studio/index.html'
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'")
  super().end_headers()
with socketserver.ThreadingTCPServer(('127.0.0.1',0),Handler) as server:
 threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_address[1]}'
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox'])
  for width,height in [(1440,900),(390,844)]:
   page=b.new_page(viewport={'width':width,'height':height},accept_downloads=True)
   errors=[];requests=[]
   page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append((r.method,r.url)))
   page.goto(origin+'/ai-studio?tool=audio')
   page.get_by_role('heading',name='Audio workshop').wait_for()
   page.locator('#neural-audio').wait_for()
   assert page.locator('#local-jingle').count()==0
   assert page.get_by_role('heading',name='Jingle composer').count()==0
   assert page.get_by_role('button',name='Compose',exact=True).count()==0
   assert page.locator('[data-audio=main]').count()==1 and page.locator('[data-audio=bg]').count()==1
   assert page.locator('[data-neural=load]').is_enabled()
   assert page.locator('[data-neural=save-srt]').is_disabled()
   assert 'No model loaded' in page.locator('[data-neural=status]').inner_text()
   assert page.request.get(origin+'/ai-studio/jingle.js').status==404
   page.goto(origin+'/workspace?tool=library')
   page.locator('#localProjectControls').wait_for()
   assert not page.locator('#cloudRestore,#cloudRecovery,#cloudConnect').count()
   assert page.get_by_role('link',name='Open local production planner').is_visible()
   assert page.locator('#importButton').count()==1 and page.locator('#backupAll').count()==1
   page.locator('#topNew').click();page.locator('#newProjectName').fill('Local QA only')
   page.locator('#newProjectConcept').fill('Author-created QA storyboard.')
   page.locator('#projectForm').get_by_role('button',name='Create project').click()
   page.get_by_text('Created Local QA only',exact=False).wait_for()
   assert page.evaluate("localStorage.getItem('lityfied.creatorlab.v2')!==null")
   assert not any(m!='GET' or not u.startswith(origin) or '/creator-lab/api' in u or 'model-runtime' in u or 'jingle.js' in u for m,u in requests),requests
   assert not errors,errors
   print(f'PASS {width}x{height}: retired composer absent, direct module 404, audio import/mastering controls remain, manual model gate, local create/backup/import and no hosted request')
   page.close()
  b.close()
 server.shutdown()
