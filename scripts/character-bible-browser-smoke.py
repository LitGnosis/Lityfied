"""Actual local browser proof; first-party production-core served from read-only integration tree."""
from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
import os,json,hashlib,base64
root=Path(__file__).resolve().parents[1]/'public';base=Path(os.environ['LITYFIED_PUBLIC_BASE'])
class H(SimpleHTTPRequestHandler):
 def translate_path(self,path):
  original=Path(super().translate_path(path))
  return str(original if original.exists() else base/original.relative_to(root))
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  self.send_header('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()')
  super().end_headers()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)));Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_port}'
png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+J+2sAAAAASUVORK5CYII=')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox'])
 for width in (390,1440):
  ctx=b.new_context(viewport={'width':width,'height':900},accept_downloads=True);page=ctx.new_page()
  req=[];err=[];page.on('request',lambda r:req.append(r.url));page.on('pageerror',lambda e:err.append(str(e)))
  page.goto(origin+'/creator-lab/showrunner-kit.html',wait_until='networkidle');n=len(req)
  page.locator('#refname').fill('Original synthetic character');page.locator('#desc').fill('Test character with a violet cloak.');page.locator('#continuity-fields summary').click()
  for i in range(4):page.locator('#variant-'+str(i)).fill('Original style variant '+str(i))
  page.locator('#asset-label').fill('Front reference');page.locator('#asset-file').set_input_files({'name':'private-test.png','mimeType':'image/png','buffer':b'fake invalid'})
  page.locator('#asset-add').click();page.wait_for_timeout(150);assert 'signature' in page.locator('#asset-status').inner_text()
  page.locator('#asset-file').set_input_files({'name':'private-test.png','mimeType':'image/png','buffer':png});page.locator('#asset-add').click();page.wait_for_timeout(150)
  digest=hashlib.sha256(png).hexdigest();assert digest in page.locator('#assets').inner_text()
  for lang in ['en','es','pt','fr','hi','ar']:
   page.locator('#voice-'+lang).fill('local-stock-'+lang)
   page.locator('#pronunciation-'+lang).fill('العربية' if lang=='ar' else 'Pronunciation '+lang)
  page.locator('#voice-rights-en').select_option('Reviewed locally');page.locator('#ref-submit').click();assert 'Invalid' in page.locator('#status').inner_text()
  page.locator('#voice-evidence-en').fill('Synthetic QA example; not real licensing evidence');page.locator('#ref-submit').click()
  assert page.locator('#refs li').count()==1
  page.locator('#action').fill('Original shot');page.locator('#checks input').check();page.locator('#compose').click();prompt=page.locator('#prompt').input_value();assert digest in prompt and 'AR voice local-stock-ar' in prompt
  with page.expect_download() as d:page.locator('#export').click()
  raw=d.value.path().read_text();data=json.loads(raw);r=data['references'][0];assert r['assets'][0]['sha256']==digest and len(r['variants'])==4 and len(r['voices'])==6
  assert 'private-test.png' not in raw and base64.b64encode(png).decode() not in raw
  page.locator('#refs button').filter(has_text='Remove').click();assert page.locator('#refs li').count()==0
  bad=json.loads(raw);bad['references'][0]['assets'][0]['sha256']='bad';page.locator('#import').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()});page.wait_for_timeout(100);assert 'rejected' in page.locator('#status').inner_text();assert page.locator('#refs li').count()==0
  page.locator('#import').set_input_files({'name':'valid.json','mimeType':'application/json','buffer':raw.encode()});page.locator('#refs li').wait_for();page.locator('#refs button').filter(has_text='Edit').click()
  assert digest in page.locator('#assets').inner_text() and page.locator('#voice-ar').input_value()=='local-stock-ar' and page.locator('#pronunciation-ar').get_attribute('dir')=='rtl'
  assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
  assert len(req)==n and not err,(req,err)
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  print('PASS',width,'4 styles, 6 voices, exact asset digest, invalid file+JSON rejected, prompt+JSON roundtrip, no network/storage')
  ctx.close()
 b.close()
