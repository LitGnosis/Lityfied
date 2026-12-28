"""Exercise actual decoded PD piano tracks on a video transport, not mock playback."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from functools import partial
from threading import Thread
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
import os, subprocess
root=Path(__file__).resolve().parents[1]/'public'
html=b'''<!doctype html><html><head><meta charset="utf-8"><script defer src="/universe/visual-soundtrack.js"></script></head><body><video id="v" muted controls preload="none"></video><div id="music"></div><button id="sun">Sun</button><button id="moon">Moon</button><button id="bang">Big Bang</button><button id="close">Close</button><script defer src="/fixture.js"></script></body></html>'''
js=b'''const v=document.getElementById('v');const m=LityfiedVisualSoundtrack.mount(v,document.getElementById('music'));for(const [b,id] of [['sun','cosmic-cycles-sun'],['moon','cosmic-cycles-moon'],['bang','cosmic-cycles-big-bang']])document.getElementById(b).onclick=()=>{v.pause();m.select(id);v.src='/fixture.mp4';v.play();};document.getElementById('close').onclick=()=>{v.pause();m.clear();v.removeAttribute('src');v.load();};'''
with TemporaryDirectory() as tmp:
 clip=Path(tmp)/'fixture.mp4';subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','color=c=black:s=320x180:r=15:d=12','-c:v','libx264','-pix_fmt','yuv420p','-an',str(clip)],check=True)
 class H(SimpleHTTPRequestHandler):
  def do_GET(self):
   if self.path in ['/fixture','/fixture.js','/fixture.mp4']:
    data,typ={'/fixture':(html,'text/html'),'/fixture.js':(js,'text/javascript'),'/fixture.mp4':(clip.read_bytes(),'video/mp4')}[self.path];self.send_response(200);self.send_header('Content-Type',typ);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
   super().do_GET()
  def log_message(self,*a):pass
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(root)));Thread(target=server.serve_forever,daemon=True).start()
 base=f'http://127.0.0.1:{server.server_port}'
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--mute-audio'])
  for mobile in (False,True):
   c=b.new_context(viewport={'width':390 if mobile else 1440,'height':840},has_touch=mobile,is_mobile=mobile);q=c.new_page();req=[];errs=[];q.on('request',lambda r:req.append(r.url));q.on('pageerror',lambda e:errs.append(str(e)));q.goto(base+'/fixture')
   assert not any('/space-visuals/' in u for u in req)
   for key,name,src in [('sun','Première Arabesque','sun'),('moon','Clair de Lune','moon'),('bang','Impromptu in C minor','big-bang')]:
    q.locator('#'+key).click();box=q.locator('.visual-soundtrack');expect(box).to_be_visible();expect(box).to_contain_text(name)
    if box.get_by_role('button',name='Play music',exact=True).is_visible():box.get_by_role('button',name='Play music',exact=True).click()
    q.wait_for_function("()=>{const a=document.querySelector('#music audio');return a.readyState>=2&&!a.paused&&a.currentTime>.15}",timeout=15000)
    assert box.locator('audio').get_attribute('src')=='/universe/space-visuals/'+src+'.mp3'
    q.locator('#v').evaluate('v=>v.currentTime=7')
    q.wait_for_function("()=>Math.abs(document.querySelector('#v').currentTime-document.querySelector('#music audio').currentTime)<.8")
    box.get_by_role('button',name='Turn off music').click();assert box.locator('audio').evaluate('a=>a.paused')
    box.get_by_role('button',name='Play music',exact=True).click();q.wait_for_function("()=>!document.querySelector('#music audio').paused")
   q.locator('#close').click();expect(box).to_be_hidden();assert box.locator('audio').get_attribute('src') is None
   q.route('**/space-visuals/sun.mp3',lambda r:r.abort())
   q.locator('#sun').click()
   expect(box).to_contain_text('Playback paused because the soundtrack could not start.')
   assert q.locator('#v').evaluate('v=>v.paused')
   q.locator('#v').evaluate('v=>v.play().catch(()=>{})')
   q.wait_for_function("()=>document.querySelector('#v').paused")
   q.unroute('**/space-visuals/sun.mp3')
   box.get_by_role('button',name='Retry sound').click()
   q.wait_for_function("()=>{const a=document.querySelector('#music audio'),v=document.querySelector('#v');return a.readyState>=2&&!a.paused&&!v.paused}",timeout=15000)
   q.locator('#close').click();expect(box).to_be_hidden()

   assert not errs and all(u.startswith(base) for u in req),(errs,req)
   print('PASS',mobile,'three real music tracks, no passive media, seek synchronization, music toggle, release')
   c.close()
  b.close()
 server.shutdown()
