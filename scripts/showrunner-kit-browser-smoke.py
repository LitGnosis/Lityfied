"""Browser proof for local reference-kit workflow. No private production files."""
import functools, http.server, json, os, pathlib, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as p, tempfile.TemporaryDirectory() as td:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  plan=pathlib.Path(td)/'plan.json'
  plan.write_text(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('./public/creator-lab/production-core.js').demo()))"],cwd=ROOT,text=True))
  for width in (390,1440):
   ctx=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True)
   requests=[];errors=[]
   def route(r):
    requests.append((r.request.method,r.request.url))
    if r.request.method in ('GET','HEAD') and r.request.url.startswith(base):r.continue_()
    else:r.abort()
   ctx.route('**/*',route)
   page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base+'/creator-lab/showrunner-kit.html',wait_until='networkidle')
   before=len(requests)
   page.locator('#name').fill('Synthetic Showrunner QA')
   page.locator('#style').fill('Violet ink, amber lantern')
   page.locator('#brief button').click()
   page.locator('#refname').fill('Original test character')
   page.locator('#desc').fill('A geometric silhouette')
   page.locator('#rights').select_option('Reviewed locally')
   page.locator('#ref-submit').click()
   assert 'Invalid' in page.locator('#status').text_content()
   page.locator('#evidence').fill('Synthetic QA fixture; do not release')
   page.locator('#ref-submit').click()
   assert page.locator('#refs li').count()==1
   page.locator('#plan').set_input_files(str(plan));page.locator('#shots option').nth(1).wait_for(state='attached')
   page.locator('#shots').select_option('0')
   page.locator('#checks input').check()
   page.locator('#compose').click()
   prompt=page.locator('#prompt').input_value()
   assert 'Original test character' in prompt and 'Wide establishing composition' in prompt and 'Synthetic QA fixture' in prompt
   with page.expect_download() as dp:page.locator('#export-prompt').click()
   assert pathlib.Path(dp.value.path()).read_text()==prompt
   page.locator('#note').fill('Record first revision');page.locator('#rev').click()
   assert 'Revision 2' in page.locator('#revision').text_content()
   assert page.evaluate('localStorage.length===0')
   with page.expect_download() as dk:page.locator('#export').click()
   file=pathlib.Path(td)/f'kit-{width}.json';dk.value.save_as(file)
   kit=json.loads(file.read_text());assert kit['revision']==2 and kit['references'][0]['name']=='Original test character'
   page.locator('#refs button').filter(has_text='Remove').click();assert page.locator('#refs li').count()==0
   page.locator('#import').set_input_files(str(file));page.locator('#refs li').wait_for()
   assert page.locator('#name').input_value()=='Synthetic Showrunner QA'
   page.locator('#remember').check()
   assert page.evaluate('localStorage.length===1')
   page.reload(wait_until='networkidle')
   after_reload=len(requests)
   assert page.locator('#name').input_value()=='Untitled project'
   page.locator('#restore').click()
   assert page.locator('#name').input_value()=='Synthetic Showrunner QA'
   page.locator('#clear').click();assert page.evaluate('localStorage.length===0')
   assert len(requests)==after_reload and all(m=='GET' and u.startswith(base) for m,u in requests)
   assert not errors, errors
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   ctx.close()
   print(f'PASS {width}px: valid reference, rejected missing rights evidence, plan import, shot prompt, JSON round trip, revision, opt-in storage and clear; no egress or post-load requests.')
  browser.close()
finally:server.shutdown()
