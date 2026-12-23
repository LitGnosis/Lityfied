"""Real local browser Kokoro and Whisper with pinned user-selected ZIPs. No paid/remote inference."""
import io, os, pathlib, re, threading, time, wave, struct
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
BASE=pathlib.Path(__file__).resolve().parents[1];RUNTIME=pathlib.Path(os.environ.get('NEURAL_RUNTIME',str(BASE/'public/ai-studio/model-runtime')))
AUDIO=BASE/'public/ai-studio/audio.js'
CODE=BASE/'public/ai-studio';QA=pathlib.Path(os.environ.get('NEURAL_QA_ASSETS',str(BASE/'qa-assets')));requests=[]
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  requests.append(self.path)
  if self.path=='/':
   data=b'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Neural audio QA</title></head><body><main id="audio"></main><script type="module" src="/harness.js"></script></body></html>';mime='text/html'
  elif self.path=='/harness.js':
   data=b'import {initNeuralAudio} from "/ai-studio/neural-audio.js";initNeuralAudio(document.querySelector("#audio"));';mime='text/javascript'
  elif self.path=='/ai-studio/audio.js':
   data=AUDIO.read_bytes();mime='text/javascript'
  elif self.path.startswith('/ai-studio/model-runtime/') and self.path.rsplit('/',1)[-1] in ['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm']:
   f=RUNTIME/self.path.rsplit('/',1)[-1];data=f.read_bytes();mime='application/wasm' if f.suffix=='.wasm' else 'text/javascript'
  elif self.path.startswith('/ai-studio/') and self.path.rsplit('/',1)[-1] in ['neural-audio.js','neural-audio-core.js','neural-audio-manifest.js','neural-audio-worker.js']:
   data=(CODE/self.path.rsplit('/',1)[-1]).read_bytes();mime='text/javascript'
  else:self.send_response(404);self.end_headers();return
  self.send_response(200);self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(data)));self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; media-src blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");self.end_headers();self.wfile.write(data)
server=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=server.serve_forever,daemon=True).start();url='http://127.0.0.1:'+str(server.server_port)
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path='/tmp/lityfied-release-20261222/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  context=browser.new_context(accept_downloads=True,viewport={'width':1280,'height':900});network=[];external=[]
  context.on('request',lambda req:network.append(req.url))
  def route(r):
   if r.request.url.startswith(url) or r.request.url.startswith('blob:'):r.continue_()
   else:external.append(r.request.url);r.abort()
  context.route('**/*',route);page=context.new_page();errors=[]
  page.on('pageerror',lambda err:errors.append(str(err)));page.on('console',lambda m:print('console',m.type,m.text[:200],flush=True) if m.type=='error' else None);page.goto(url)
  q=lambda key:page.locator('[data-neural="'+key+'"]')
  expect(q('generate')).to_be_disabled()
  # invalid ZIP cannot initialize a model or inference.
  q('pack').set_input_files({'name':'invalid.zip','mimeType':'application/zip','buffer':b'wrong'})
  q('load').click();expect(q('status')).to_have_text(re.compile('^Local inference stopped:'),timeout=15000)
  expect(q('generate')).to_be_disabled()
  q('pack').set_input_files(str(QA/'Lityfied_Kokoro_English_Model_Pack.zip'))
  start=time.monotonic();q('load').click()
  expect(q('status')).to_have_text(re.compile('^(Verified kokoro model loaded|Local inference stopped|Local worker failed)'),timeout=300000)
  print('Kokoro load',q('status').inner_text(),time.monotonic()-start,flush=True)
  assert 'Verified kokoro model loaded' in q('status').inner_text()
  q('text').fill('This is a local speech test. Stay lit.')
  q('generate').click()
  expect(q('status')).to_have_text(re.compile('^(Kokoro completed real local synthesis|Local inference stopped|Output validation failed|Local worker failed)'),timeout=300000)
  print('Kokoro generation',q('status').inner_text(),q('ttsstats').inner_text(),flush=True)
  assert q('status').inner_text().startswith('Kokoro completed')
  with page.expect_download() as d:q('wav').click()
  wav=d.value.path();data=wav.read_bytes()
  with wave.open(io.BytesIO(data),'rb') as w:
   rate=w.getframerate();n=w.getnframes();channels=w.getnchannels();peak=max(abs(v) for v in struct.unpack('<'+'h'*n,w.readframes(n)))
   assert channels==1 and rate==24000 and n/rate>1 and peak>10000
  print('WAV actual',n,rate,peak,n/rate,flush=True)
  q('preview').evaluate('(el)=>el.play()');page.wait_for_timeout(300);assert q('preview').evaluate('(el)=>el.currentTime')>.1
  q('mode').select_option('whisper');expect(q('transcribe')).to_be_disabled()
  q('pack').set_input_files(str(QA/'Lityfied_Whisper_English_Model_Pack.zip'))
  start=time.monotonic();q('load').click()
  expect(q('status')).to_have_text(re.compile('^(Verified whisper model loaded|Local inference stopped|Local worker failed)'),timeout=300000)
  print('Whisper load',q('status').inner_text(),time.monotonic()-start,flush=True)
  assert 'Verified whisper model loaded' in q('status').inner_text()
  q('recording').set_input_files({'name':'kokoro-generated-fixture.wav','mimeType':'audio/wav','buffer':data});q('transcribe').click()
  expect(q('status')).to_have_text(re.compile('^(Whisper completed real local transcription|Local inference stopped|Output validation failed|Local worker failed)'),timeout=300000)
  result=q('transcript').input_value()
  print('Whisper output',q('status').inner_text(),repr(result),q('captionstatus').inner_text(),flush=True)
  assert q('status').inner_text().startswith('Whisper completed') and 'speech' in result.lower() and 'test' in result.lower()
  with page.expect_download() as d:q('save-text').click()
  assert d.value.path().read_text()==result
  if q('save-srt').is_enabled():
   with page.expect_download() as d:q('save-srt').click()
   print('SRT actual',d.value.path().read_text(),flush=True)
  q('reset').click();expect(q('transcribe')).to_be_disabled();assert not q('transcript').input_value()
  print('Network requests',requests,'external',external,'page errors',errors,flush=True)
  assert not external and not errors
  assert not any('/verified-audio-models/' in x for x in requests),requests
  browser.close()
finally:server.shutdown()
