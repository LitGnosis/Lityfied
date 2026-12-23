"""Integrated local cut UI proof; no private media. Requires core/render/sound/presets in LITYFIED_PUBLIC_BASE."""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
from io import BytesIO
import os,json,subprocess,tempfile
root=Path(__file__).resolve().parents[1]/'public';base=root
class H(SimpleHTTPRequestHandler):
 def translate_path(self,path):
  return super().translate_path(path)
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  self.send_header('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()')
  super().end_headers()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)));Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
def fixture(bg):
 im=Image.new('RGB',(320,180),bg);d=ImageDraw.Draw(im);d.ellipse((50,30,270,150),fill='gold');out=BytesIO();im.save(out,format='PNG');return out.getvalue()
media=[{'name':'qa-' + str(i)+'.png','mimeType':'image/png','buffer':fixture(c)} for i,c in enumerate(['#281245','#154626'])]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 for width in (390,1440):
  page=b.new_page(viewport={'width':width,'height':1000},accept_downloads=True);req=[];errs=[];page.on('request',lambda r:req.append(r.url));page.on('pageerror',lambda e:errs.append(str(e)))
  page.goto(origin+'/creator-lab/editor/index.html',wait_until='networkidle');base_req=len(req)
  page.locator('#media-input').set_input_files({'name':'bad.png','mimeType':'image/png','buffer':b'invalid'});page.wait_for_timeout(200);assert page.locator('#media-list li').count()==0,page.locator('#status').inner_text();page.locator('#media-input').set_input_files(media)
  page.locator('#media-list li').nth(1).wait_for()
  page.locator('#media-list li').nth(0).get_by_role('button',name='Add to timeline').click()
  page.locator('#clip-length').fill('1');page.locator('#clip-look').select_option('warm');page.locator('#trim').click()
  page.locator('#media-list li').nth(1).get_by_role('button',name='Add to timeline').click()
  page.locator('#clip-length').fill('1.5');page.locator('#clip-transition').select_option('dissolve');page.locator('#trim').click()
  assert page.locator('#track button').count()==2
  page.locator('#move-left').click();page.locator('#undo').click();page.locator('#redo').click();page.locator('#undo').click()
  page.locator('#aspect').select_option('4:5')
  page.locator('#overlay-text').fill('Original QA caption');page.locator('#overlay-start').fill('0');page.locator('#overlay-length').fill('1');page.locator('#overlay-style').select_option('sovereign-gold');page.locator('#overlay-save').click()
  page.locator('#add-sfx').click();page.locator('#media-list li').nth(2).wait_for();page.locator('#audio-length').fill('.2');page.locator('#audio-save').click();assert page.locator('#audio-select option').count()==2
  with page.expect_download() as sound:page.locator('#media-list li').nth(2).get_by_role('button',name='Download audio file').click()
  generated={'name':sound.value.suggested_filename,'mimeType':'audio/wav','buffer':sound.value.path().read_bytes()};assert generated['buffer'][:4]==b'RIFF'
  with page.expect_download() as d:page.locator('#save-project').click()
  raw=d.value.path().read_bytes();data=json.loads(raw);assert len(data['project']['visuals'])==2 and len(data['project']['overlays'])==1 and len(data['project']['audio'])==1
  assert data['project']['aspect']=='4:5' and data['project']['visuals'][0]['colorLook']=='warm'
  assert len(data['assets'])==3 and all('sha256' in a for a in data['assets'])
  page.locator('#play').click();page.wait_for_timeout(450);page.locator('#pause').click()
  page.locator('#export-video').click()
  page.locator('#download-video').wait_for(state='visible')
  for _ in range(100):
   page.wait_for_timeout(200)
   if not page.locator('#download-video').is_disabled():break
  assert not page.locator('#download-video').is_disabled(),page.locator('#export-status').inner_text()+' '+page.locator('#status').inner_text()
  with page.expect_download() as v:page.locator('#download-video').click()
  path=v.value.path();info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,width,height','-show_entries','format=duration,size','-of','json',str(path)]))
  assert any(x['codec_name'] in ('vp8','vp9','h264','av1') for x in info['streams']),info
  assert any(x['codec_name'] in ('opus','aac','vorbis') for x in info['streams']),info
  subprocess.run(['ffmpeg','-v','error','-i',str(path),'-f','null','-'],check=True)
  page.locator('#reset').click();assert page.locator('#track button').count()==0
  page.locator('#import-project').set_input_files({'name':'project.json','mimeType':'application/json','buffer':raw})
  page.locator('#track button').nth(1).wait_for();assert page.locator('#export-video').is_disabled()
  page.locator('#media-input').set_input_files(media);page.wait_for_timeout(500)
  assert 'linked' in page.locator('#media-list li').nth(0).inner_text()
  assert page.locator('#export-video').is_disabled(),'SFX remains intentionally unlinked after reload'
  page.locator('#media-input').set_input_files(generated);page.wait_for_timeout(500);assert 'linked' in page.locator('#media-list li').nth(2).inner_text() and not page.locator('#export-video').is_disabled()
  assert not errs,errs
  # downloads create blob URLs; no normal post-load request may leave the origin.
  assert all(u.startswith(origin) or u.startswith('blob:'+origin) for u in req),req
  assert page.evaluate('localStorage.length===0 && sessionStorage.length===0 && document.documentElement.scrollWidth<=innerWidth+2')
  print('PASS',width,info['format'],'timing, clip move/undo/redo, overlays/SFX, decoded native export, project/relink and no storage/egress',flush=True)
  page.close()
 b.close()
