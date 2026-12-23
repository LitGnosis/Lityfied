import os, subprocess, json, threading, http.server, tempfile
from functools import partial
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/fixture.html':
   data=b'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Local style QA</title><link rel="stylesheet" href="/public/ai-studio/animation.css"><main id="studio"></main><script type="module">import {initAnimation} from "/public/ai-studio/animation.js";window.studio=initAnimation(document.querySelector("#studio"));</script>'
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data);return
  return super().do_GET()
 def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/lityfied-release-20261222/chromium'),args=['--no-sandbox','--disable-gpu'])
 for mobile in [False, True]:
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 960},has_touch=mobile,is_mobile=mobile,accept_downloads=True)
  p=c.new_page();errors=[];egress=[]
  p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:egress.append(r.url) if not (r.url.startswith(origin) or r.url.startswith('blob:'+origin)) else None)
  p.on('dialog',lambda d:d.accept());p.goto(origin+'/fixture.html');p.wait_for_function('window.studio')
  p.get_by_role('button',name='New blank project').click();p.get_by_label('Seconds',exact=True).fill('2');p.get_by_label('Seconds',exact=True).blur()
  p.get_by_label('Caption (optional)').fill('Every journey begins with a choice. Stay lit.');p.get_by_label('Caption (optional)').blur()
  # Read plain canvas pixels deterministically, same frame and shape.
  signature=lambda:p.evaluate("document.querySelector('canvas').toDataURL()")
  base=signature();p.get_by_label('Color look').select_option('amber');amber=signature();assert amber!=base
  p.get_by_label('Color look').select_option('original');assert signature()==base
  p.get_by_label('Color look').select_option('noir');assert signature()!=base
  p.get_by_label('Color look').select_option('twilight');assert signature()!=amber
  p.get_by_label('Caption style').select_option('settle');settled=signature();assert p.evaluate('window.studio.getProject().captionStyle')=='settle'
  p.get_by_label('Caption style').select_option('cinema');assert signature()!=settled
  # Imported JSON preserves optional settings and exact authored caption; SRT remains scene-timed.
  p.get_by_label('Caption style').select_option('settle')
  with p.expect_download() as out:p.get_by_role('button',name='Download project JSON').click()
  project=Path(temp)/'project.json';out.value.save_as(project)
  j=json.loads(project.read_text());assert j['look']=='twilight' and j['captionStyle']=='settle'
  p.get_by_label('Import local animation project').set_input_files(str(project));p.wait_for_function("document.querySelector('[role=status]').textContent==='Project imported. Confirm media rights before exporting.'")
  assert p.get_by_label('Color look').input_value()=='twilight' and p.get_by_label('Caption style').input_value()=='settle'
  with p.expect_download() as out:p.get_by_role('button',name='Download SRT captions').click()
  sub=Path(temp)/'captions.srt';out.value.save_as(sub);assert 'Every journey begins with a choice. Stay lit.' in sub.read_text()
  p.get_by_label('Resolution').select_option('720' if mobile else '1080')
  p.get_by_label('I confirm the selected media and text are mine to use or properly licensed for this export.').check()
  p.get_by_role('button',name='Render real MP4 video').click();link=p.get_by_role('link',name='Download recorded MP4');link.wait_for(timeout=18000)
  with p.expect_download() as out:link.click()
  file=Path(temp)/('phone.mp4' if mobile else 'desktop.mp4');out.value.save_as(file)
  video=p.locator('.la-output video');video.evaluate('(v)=>v.play()');p.wait_for_function("document.querySelector('.la-output video').currentTime>.3");video.evaluate('(v)=>v.pause()')
  probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,width,height:format=duration','-of','json',str(file)]));v=probe['streams'][0]
  status=p.locator('[role=status]').inner_text()
  assert v['codec_name']=='h264',probe
  if mobile:assert (v['width'],v['height'])==(1280,720),probe
  else:assert (v['width'],v['height'])==(1920,1080) or ((v['width'],v['height'])==(1280,720) and '720p fallback' in status),(probe,status)
  print('actual dimensions and status',v,status,flush=True)
  subprocess.check_call(['ffmpeg','-v','error','-i',str(file),'-fps_mode','passthrough','-enc_time_base:v','1:1000000','-f','null','-'])
  # Inspect a native encoded frame with caption, not only preview screenshots.
  output=Path(os.environ.get('QA_OUT',str(root)))/('polish-phone.png' if mobile else 'polish-desktop.png')
  subprocess.check_call(['ffmpeg','-v','error','-y','-ss','0.6','-i',str(file),'-frames:v','1','-vf','scale=800:-1','-threads','1',str(output)])
  assert not errors and not egress,(errors,egress)
  if mobile:assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  print(('mobile' if mobile else 'desktop')+' actual export + deterministic color, kinetic caption style, roundtrip, SRT and no egress PASS',probe,flush=True);c.close()
 b.close()
server.shutdown()
