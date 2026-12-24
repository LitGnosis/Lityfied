"""Actual browser module/VTT and installed local-voice capability; no generated test audio."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os
ROOT=Path(__file__).resolve().parents[1]/'public'
HTML=b'<!doctype html><html><button id="voices">Check installed local voices</button><p id="status">Not checked</p><video id="video"></video><script type="module" src="/qa.mjs"></script></html>'
JS=b"""import {timeline,sceneAt,buildVtt,createVoicePreview} from '/universe/anime-studio/dialogue.mjs';
const project={version:1,scenes:[{id:'one',duration:1.5,speaker:'Kael',dialogue:'Welcome & hello'},{id:'two',duration:2.25,speaker:'Lyra',dialogue:'Second scene'}]};
const preview=createVoicePreview();
window.capability={supported:preview.supported, duration:timeline(project).duration, next:sceneAt(project,1.5).scene.id, voicesChecked:false};
const bytes=new Blob([buildVtt(project)],{type:'text/vtt'}),url=URL.createObjectURL(bytes);
const track=document.createElement('track');track.kind='captions';track.label='Authored';track.src=url;
document.querySelector('video').append(track);track.track.mode='hidden';
track.addEventListener('load',()=>{window.cues=Array.from(track.track.cues).map(c=>({start:c.startTime,end:c.endTime,text:c.text}));URL.revokeObjectURL(url)});
document.querySelector('#voices').onclick=()=>{window.capability.voicesChecked=true;const voices=preview.listVoices();window.capability.localNames=voices.map(v=>v.name);if(!voices.length){const outcome=preview.speak({text:'Preview check'});window.capability.result=outcome.ok;document.querySelector('#status').textContent=outcome.reason;}else document.querySelector('#status').textContent='Installed local voices available: '+voices.length;};
"""
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; media-src 'self' blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
 def do_GET(self):
  if self.path in ('/','/qa.mjs'):
   data=HTML if self.path=='/' else JS
   self.send_response(200);self.send_header('Content-Type','text/html' if self.path=='/' else 'application/javascript');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  return super().do_GET()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=str(ROOT)));Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_port}'
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--mute-audio'])
  for mobile in [False,True]:
   page=b.new_page(viewport={'width':390 if mobile else 1280,'height':844},has_touch=mobile,is_mobile=mobile)
   req=[];errors=[];page.on('request',lambda r:req.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(origin)
   page.wait_for_function("()=>window.capability&&window.cues")
   assert page.evaluate('window.capability.duration===3.75&&window.capability.next==="two"&&!window.capability.voicesChecked')
   assert page.evaluate('window.cues')==[{'start':0,'end':1.5,'text':'Kael: Welcome &amp; hello'},{'start':1.5,'end':3.75,'text':'Lyra: Second scene'}]
   expect(page.locator('#status')).to_have_text('Not checked')
   page.locator('#voices').click();state=page.evaluate('window.capability')
   assert state['voicesChecked']
   if not state['localNames']:
    assert state['result'] is False;assert 'voice' in page.locator('#status').inner_text().lower() or 'not supported' in page.locator('#status').inner_text().lower()
   else:
    assert page.locator('#status').inner_text().startswith('Installed local voices available')
   assert all(url.startswith(origin) or url.startswith('blob:'+origin) for url in req),req
   assert not errors,errors
   print('PASS','mobile emulated' if mobile else 'desktop','actual native WebVTT cue parse and explicit local voice enumeration; local voice count',len(state['localNames']),flush=True)
   page.close()
  b.close()
finally:srv.shutdown()
