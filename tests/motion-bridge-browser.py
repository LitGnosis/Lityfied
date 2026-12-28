"""Private browser QA: actual local manifest/reference, explicit external link,
offline launcher dry run, and optional exact owner-authorized generated MP4 import/export."""
import os,threading,http.server,tempfile,subprocess,json,hashlib
from pathlib import Path
from functools import partial
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_GET(self):
  target={'/creator-lab':'/creator-lab/landing.html','/creator-lab/editor':'/creator-lab/editor/index.html'}.get(self.path)
  if target:
   self.send_response(302);self.send_header('Location',target);self.end_headers();return
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self' 'unsafe-inline';img-src 'self' data: blob:;media-src 'self' blob:;connect-src 'none';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'")
  super().end_headers()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root/'public')));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
with tempfile.TemporaryDirectory() as folder,sync_playwright() as p:
 t=Path(folder);image=t/'reference.png';subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=0x3D1950:s=180x320','-frames:v','1','-threads','1',str(image)],check=True)
 (t/'wan').mkdir();(t/'model').mkdir();(t/'wan'/'generate.py').write_text('raise RuntimeError("Do not execute in dry-run test")');(t/'model'/'fixture.bin').write_bytes(b'not a real model, validation fixture only')
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
 for mobile in [False,True]:
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile,accept_downloads=True,permissions=['clipboard-read','clipboard-write'])
  page=c.new_page();errors=[];outside=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:outside.append(r.url) if not r.url.startswith((origin,'blob:'+origin)) else None)
  page.goto(origin+'/creator-lab');expect(page.get_by_role('link',name='Motion shot prep · Wan local bridge',exact=False)).to_have_count(0);page.goto(origin+'/creator-lab/motion-bridge.html')
  expect(page.get_by_role('heading',name='Turn a story into cinematic shots.')).to_be_visible()
  expect(page.locator('#reference')).to_be_enabled();page.locator('#example').click();page.locator('#rights').check();page.locator('#reference').set_input_files(str(image));expect(page.locator('#reference-info')).to_contain_text('180 × 320')
  page.locator('#prepare').click();expect(page.locator('#summary')).to_contain_text('3 planned shots')
  page.get_by_role('button',name='Copy shot-01 prompt').click();expect(page.locator('#status')).to_contain_text('prompt copied')
  assert page.evaluate('navigator.clipboard.readText()').startswith('Photorealistic')
  path=t/('mobile' if mobile else 'desktop');path.mkdir()
  with page.expect_download() as d:page.locator('#download-reference').click()
  d.value.save_as(path/'wan-reference.png')
  with page.expect_download() as d:page.locator('#download').click()
  d.value.save_as(path/'manifest.json')
  m=json.loads((path/'manifest.json').read_text());assert m['reference']['sha256']==hashlib.sha256((path/'wan-reference.png').read_bytes()).hexdigest();assert m['hostedGeneration'] is False
  args=['python',str(root/'public/creator-lab/longform-tools/run-wan-local.py'),str(path/'manifest.json'),'--wan-dir',str(t/'wan'),'--model-dir',str(t/'model'),'--output',str(path/'out')]
  result=json.loads(subprocess.check_output(args));assert result['status']=='VALIDATED_ONLY' and result['generated_clips']==0 and len(result['commands'])==3 and not (path/'out').exists()
  original=(path/'wan-reference.png').read_bytes();(path/'wan-reference.png').write_bytes(original[:-1]+bytes([original[-1]^1]));blocked=subprocess.run(args,capture_output=True,text=True);assert blocked.returncode==2 and 'reference bytes changed' in blocked.stderr;(path/'wan-reference.png').write_bytes(original)

  assert page.get_by_role('link',name='Open independent public demo ↗').get_attribute('href')=='https://huggingface.co/spaces/zerogpu-aoti/wan2-2-fp8da-aoti-faster'
  assert not outside;assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  page.screenshot(path=f'/tmp/motion-bridge-{mobile}.png',full_page=True)
  # Explicit navigation into existing Cut and manual local media import, not an upload.
  page.get_by_role('link',name='Open Lityfied Cut',exact=True).click();expect(page.locator('h1')).to_have_text('Lityfied Cut')
  actual=os.environ.get('WAN_QA_CLIP')
  if actual:
   clip=Path(actual);assert hashlib.sha256(clip.read_bytes()).hexdigest()=='9821dc47a7e7b9b044fd62f4f6454980e09942c3761cd66e1884a0b9f462713c'
   page.locator('#media-input').set_input_files(str(clip));page.wait_for_timeout(1800);print('CUT import status',mobile,page.locator('#status').inner_text(),errors,flush=True);expect(page.locator('#media-list li')).to_have_count(1,timeout=12000);expect(page.locator('#media-input')).to_be_enabled()
   page.get_by_role('button',name='＋ Add to timeline').first.click();expect(page.locator('.lane-block.visual')).to_have_count(1)
   page.locator('#seek').evaluate("(e)=>{e.value=1;e.dispatchEvent(new Event('input'))}");page.wait_for_timeout(300)
   # User explicitly allowed this silent proof only. No generated audio or public upload.
   page.locator('#allow-muted').check();page.locator('#aspect').select_option('9:16' if mobile else '16:9');page.locator('#export-video').click();expect(page.locator('#download-video')).to_be_enabled(timeout=25000)
   with page.expect_download() as d:page.locator('#download-video').click()
   out=path/d.value.suggested_filename;d.value.save_as(out)
   probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height:format=duration','-of','json',str(out)]));assert len(probe['streams'])>=1 and probe['streams'][0]['codec_type']=='video' and float(probe['format']['duration'])>=2.5
   subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(out),'-map','0:v:0','-f','null','-'],check=True)
   print('ACTUAL owner clip visual-only Cut export',mobile,probe,flush=True)
  assert not errors,errors;assert not outside,outside
  print('PASS',mobile,'hidden from public landing, private loopback fixture, private reference preview/hash, actual JSON downloads, copied prompt, offline dry-run, explicit demo link, local Cut entry',flush=True)
  c.close()
 b.close()
server.shutdown()
