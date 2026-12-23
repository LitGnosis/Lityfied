from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
import os,json
class H(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  self.send_header('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()')
  super().end_headers()
root=Path(__file__).resolve().parents[1]/'public';s=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)));Thread(target=s.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{s.server_port}'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox'])
 for width in [390,1440]:
  page=b.new_page(viewport={'width':width,'height':900},accept_downloads=True);req=[];err=[]
  page.on('request',lambda r:req.append(r.url));page.on('pageerror',lambda e:err.append(str(e)))
  page.goto(origin+'/creator-lab/campaign-kit.html',wait_until='networkidle');n=len(req)
  page.locator('#paste').fill('<img src="https://example.com/trap">');page.locator('#metadata').click();assert 'plain text' in page.locator('#notice').inner_text()
  page.locator('#paste').fill('og:title: Sample notebook\nog:description: A plain notebook.\nog:url: https://example.com/book');page.locator('#metadata').click()
  assert page.locator('#title').input_value()=='Sample notebook';assert page.locator('#url').input_value()=='https://example.com/book'
  for k,v in {'name':'Example Brand','primary':'#D4AF37','secondary':'#271137','tagline':'Simple notebooks','audience':'readers','facts':'Contains 60 pages.\nUses recycled paper.','price':'USD 19.00'}.items():page.locator('#'+k).fill(v)
  page.locator('#build').click();assert page.locator('#drafts').is_hidden()
  page.locator('#review').check();page.locator('#build').click();assert page.locator('.hook').count()==3
  page.locator('#hook-1-text').fill('Reviewed alternative: a plain notebook for readers.')
  with page.expect_download() as d:page.locator('#download').click()
  c=json.loads(d.value.path().read_text());assert c['hooks'][1]['text'].startswith('Reviewed alternative');assert c['planningOnly'];assert c['product']['url']=='https://example.com/book'
  with page.expect_download() as d:page.locator('#text').click()
  assert 'DRAFT ONLY' in d.value.path().read_text()
  with page.expect_download() as d:page.locator('#export-brand').click()
  raw=d.value.path().read_bytes();page.locator('#clear').click();assert page.locator('#name').input_value()=='' and page.locator('#drafts').is_hidden()
  page.locator('#import-brand').set_input_files({'name':'kit.json','mimeType':'application/json','buffer':raw});page.wait_for_timeout(150)
  assert page.locator('#name').input_value()=='Example Brand' and not page.locator('#review').is_checked()
  assert len(req)==n and not err,(req,err)
  assert page.evaluate('localStorage.length===0 && sessionStorage.length===0 && document.documentElement.scrollWidth<=innerWidth+2')
  print('PASS',width,'HTML rejected; pasted metadata, 3 reviewed editable hooks, brand and campaign downloads/import; zero requests/storage')
  page.close()
 b.close()
