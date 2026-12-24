"""Local, network-blocked full editor interaction; no billing or live generation."""
import os,threading,http.server,tempfile,subprocess
from pathlib import Path
from functools import partial
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def end_headers(self):
  self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with tempfile.TemporaryDirectory() as t, sync_playwright() as pw:
 t=Path(t);img=t/'card.png';caps=t/'captions.srt';audio=t/'voice.wav';logo=t/'logo.png'
 subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=0x3D1950:s=320x180','-frames:v','1','-threads','1',str(img)],check=True)
 subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=0xFFD700:s=128x128','-frames:v','1','-threads','1',str(logo)],check=True)
 # Resample already-owned studio narration. No new synthesized content.
 source=next((root/'public/media/audio/the-programming').glob('pilot-beat-*-voice-*.mp3'))
 subprocess.run(['ffmpeg','-v','error','-i',str(source),'-t','2.5','-ac','1','-ar','24000',str(audio)],check=True)
 caps.write_text('1\n00:00:00,100 --> 00:00:01,000\nStay LIT\n\n2\n00:00:01,100 --> 00:00:02,500\nAwaken. Protect. Evolve.\n')
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
 for mobile in (False,True):
  p=b.new_page(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 960},is_mobile=mobile,has_touch=mobile,accept_downloads=True)
  errors=[];egress=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:egress.append(r.url) if not r.url.startswith((origin,'blob:'+origin)) else None)
  p.goto(origin+'/creator-lab/editor/index.html')
  p.locator('#media-input').set_input_files([str(img),str(audio),str(logo)]);p.wait_for_timeout(1500);print('media',p.locator('#media-list').inner_text(),p.locator('#status').inner_text(),errors,flush=True);p.wait_for_function("()=>document.querySelectorAll('#media-list li').length===3 && !document.getElementById('media-input').disabled")
  p.get_by_role('button',name='＋ Add to timeline').first.click();p.wait_for_timeout(400)
  p.locator('#seek').evaluate("(e)=>{e.value=1.5;e.dispatchEvent(new Event('input'))}")
  p.wait_for_timeout(220);p.locator('#split').click()
  assert p.locator('.lane-block.visual').count()==2
  p.locator('#undo').click();assert p.locator('.lane-block.visual').count()==1
  p.locator('#redo').click();assert p.locator('.lane-block.visual').count()==2
  p.locator('#undo').click()
  p.locator('#layer-asset').select_option(label='logo.png');p.locator('#layer-length').fill('2.8');p.locator('#layer-end-x').fill('.2');p.locator('#layer-save').click()
  assert p.locator('.lane-block.layer').count()==1
  p.wait_for_timeout(200)
  p.locator('#seek').evaluate("(e)=>{e.value=.2;e.dispatchEvent(new Event('input'))}");p.wait_for_timeout(180)
  color=p.locator('#preview').evaluate("(c)=>Array.from(c.getContext('2d').getImageData(Math.floor(c.width*.8),Math.floor(c.height*.2),1,1).data)")
  assert color[0]>180 and color[1]>140,color
  p.locator('#caption-file').set_input_files(str(caps))
  p.wait_for_function("()=>document.querySelectorAll('.lane-block.overlay').length===2")
  p.locator('#audio-length').fill('2.1');p.locator('#audio-start').fill('0');p.locator('#audio-fade-in').fill('0.2');p.locator('#audio-fade-out').fill('0.3');p.locator('#audio-save').click()
  assert p.locator('.lane-block.audio').count()==1
  p.locator('#analyze-audio').click();p.get_by_text("approximate timeline markers",exact=False).wait_for()
  p.locator('#aspect').select_option('9:16' if mobile else '16:9')
  p.wait_for_timeout(250)
  p.locator('#export-video').click()
  p.wait_for_function("()=>!document.getElementById('download-video').disabled",timeout=18000)
  with p.expect_download() as dl:p.locator('#download-video').click()
  out=t/('mobile.webm' if mobile else 'desktop.webm');dl.value.save_as(out)
  probe=subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,width,height','-of','json',str(out)]).decode();assert 'audio' in probe and 'video' in probe,probe
  assert not errors and not egress,(errors,egress)
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
  p.screenshot(path='/tmp/cut-ui-'+('mobile' if mobile else 'desktop')+'.png',full_page=True)
  print('PASS', 'mobile' if mobile else 'desktop', probe,flush=True)
  p.close()
 b.close()
server.shutdown()
