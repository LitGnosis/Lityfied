from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from functools import partial
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,json
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  self.send_header("Permissions-Policy","camera=(), microphone=(), geolocation=(), payment=()")
  super().end_headers()
root=Path(__file__).resolve().parents[1]/'public';s=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));Thread(target=s.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox'])
 origin=f'http://127.0.0.1:{s.server_port}'
 for width in [390,1440]:
  page=b.new_page(viewport={'width':width,'height':900},accept_downloads=True)
  errs=[];req=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('request',lambda r:req.append(r.url))
  page.goto(origin+'/creator-lab/localization.html')
  page.locator('#input').fill('1\n00:00:01,235 --> 00:00:02,567\nHello.\n\n2\n00:00:03,001 --> 00:00:04,999\nGoodbye.')
  page.locator('#load').click();assert page.locator('#notice').inner_text().startswith('2 timed cues')
  base=len(req)
  for lang,words in [('en',['Hello.','Goodbye.']),('es',['Hola.','Adiós.']),('pt',['Olá.','Adeus.']),('fr',['Bonjour.','Au revoir.']),('hi',['नमस्ते।','अलविदा।']),('ar',['مرحبا.','وداعا.'])]:
   page.locator('button[data-lang="'+lang+'"]').click();page.locator('#cue').select_option('0')
   if lang=='ar':assert page.locator('#translation').get_attribute('dir')=='rtl'
   page.locator('#translation').fill(words[0]);page.locator('#save').click();page.locator('#next').click();page.locator('#translation').fill(words[1]);page.locator('#save').click()
   assert page.locator('#progress').inner_text()=='2 / 2 cues completed'
   for f,stamp in [('srt','00:00:01,235'),('vtt','00:00:01.235')]:
    with page.expect_download() as d: page.locator('#'+f).click()
    result=d.value.path().read_text();assert stamp in result and all(w in result for w in words),result
  with page.expect_download() as d:page.locator('#project').click()
  file=d.value.path();obj=json.loads(file.read_text());assert obj['cues'][0]['translations']['ar']=='مرحبا.'
  page.locator('#reset').click();assert page.locator('#workspace').is_hidden()
  page.locator('#file').set_input_files({'name':'project.json','mimeType':'application/json','buffer':file.read_bytes()})
  page.locator('#workspace').wait_for(state='visible');assert page.locator('#notice').inner_text().startswith('2 timed cues')
  assert len(req)==base and not errs,(req,errs)
  assert page.evaluate("document.documentElement.scrollWidth <= innerWidth && localStorage.length===0 && sessionStorage.length===0")
  print('PASS',width,'12 caption downloads + JSON roundtrip; Arabic RTL; no post-load network/storage')
  page.close()
 b.close()
