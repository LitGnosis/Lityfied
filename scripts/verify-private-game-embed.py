"""Exercise the real private embed at two distinct local origins; no requests to production."""
import hashlib, importlib.util, os, tempfile, threading
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent.parent
spec=importlib.util.spec_from_file_location('embed',ROOT/'scripts/build-private-game-embed.py')
sdk=importlib.util.module_from_spec(spec);spec.loader.exec_module(sdk)
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,ancestor,**kw):self.ancestor=ancestor;super().__init__(*a,**kw)
 def end_headers(self):
  self.send_header('Content-Security-Policy','frame-ancestors '+self.ancestor)
  super().end_headers()
 def log_message(self,*a):pass
for invalid in ('*','http://external.example','https://user:pass@example.com','https://example.com/path','https://example.com:443','https://example.com?token=x'):
 try:sdk.origin(invalid)
 except ValueError:pass
 else:raise AssertionError('Unsafe origin was accepted: '+invalid)
assert sdk.origin('https://example.com')=='https://example.com'
with tempfile.TemporaryDirectory() as directory:
 out=Path(directory)/'package'
 host=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(out/'host'),ancestor="'none'"))
 host_origin=f'http://127.0.0.1:{host.server_port}'
 game=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(out/'games'),ancestor=host_origin))
 game_origin=f'http://127.0.0.1:{game.server_port}'
 try:sdk.build(out,host_origin,host_origin,'Invalid')
 except ValueError:pass
 else:raise AssertionError('Same-origin sandbox accepted')
 manifest=sdk.build(out,host_origin,game_origin,'<Partner & Co>')
 for name,details in manifest['files'].items():
  assert hashlib.sha256((out/name).read_bytes()).hexdigest()==details['sha256']
 second=Path(directory)/'repeat'
 repeat=sdk.build(second,host_origin,game_origin,'<Partner & Co>')
 assert repeat==manifest
 rogue_root=Path(directory)/'rogue';rogue_root.mkdir()
 (rogue_root/'index.html').write_text('<iframe src="'+game_origin+'/crystal-awakening/index.html"></iframe>')
 rogue=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(rogue_root),ancestor="'none'"))
 rogue_origin=f'http://127.0.0.1:{rogue.server_port}'
 for srv in (host,game,rogue):threading.Thread(target=srv.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
  for mobile in (False,True):
   c=browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1440,'height':900},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
   c.add_init_script("window.addEventListener('message', e=>{if(e.data?.command==='hello')window.__qaSession=e.data.session;});")
   p=c.new_page();external=[];errors=[]
   p.route('**/*',lambda r:r.continue_() if any(r.request.url.startswith(o+'/') for o in (host_origin,game_origin)) else (external.append(r.request.url),r.abort()))
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(host_origin)
   assert p.locator('#brand').inner_text()=='<Partner & Co> · Powered by Lityfied'
   def press(l): (l.tap if mobile else l.click)()
   def load(slug):
    p.locator('#game').select_option(slug);press(p.locator('#load'))
    p.get_by_text("Verified evaluation bridge ready",exact=True).wait_for()
    return p.frame_locator('iframe').first
   def move(f):
    press(f.locator('#hint'))
    ids=f.locator('.tile.suggest').evaluate_all('(els)=>els.map(x=>x.dataset.pos)')
    for i in ids:press(f.locator('[data-pos="'+i+'"]'))
   f=load('crystal-awakening');before=int(f.locator('#moves').inner_text());move(f)
   assert int(f.locator('#moves').inner_text())==before-1 and p.locator('#play-count').inner_text()=='0'
   press(p.locator('#metrics'))
   first=p.frames[1]
   nonce=first.evaluate('window.__qaSession')
   assert nonce
   # Forged message from enrolled game with wrong session must not count.
   first.evaluate("(origin)=>parent.postMessage({sdk:'lityfied-evaluation',version:1,game:'crystal-awakening',session:'00000000000000000000000000000000',event:'play-start'},origin)",host_origin)
   # Correct session sent by a different window from the same game origin must not count.
   p.evaluate("(url)=>{let f=document.createElement('iframe');f.id='rogue';f.src=url;document.body.append(f);}",game_origin+'/crystal-awakening/index.html')
   rogue_frame=p.frame_locator('#rogue')
   rogue_frame.locator('#board .tile').first.wait_for()
   p.frames[-1].evaluate("([origin,nonce])=>parent.postMessage({sdk:'lityfied-evaluation',version:1,game:'crystal-awakening',session:nonce,event:'play-start'},origin)",[host_origin,nonce])
   p.wait_for_timeout(100);assert p.locator('#play-count').inner_text()=='0'
   p.evaluate("document.querySelector('#rogue').remove()")
   move(f);p.wait_for_timeout(200)
   assert p.locator('#play-count').inner_text()=='1'
   move(f);assert p.locator('#play-count').inner_text()=='1'
   saved_moves=f.locator('#moves').inner_text()
   p.frames[1].evaluate('location.reload()')
   for _ in range(80):
    p.wait_for_timeout(50)
    try:
     new_nonce=p.frames[1].evaluate('window.__qaSession')
     if new_nonce and new_nonce!=nonce and 'bridge ready' in p.locator('#status').inner_text():break
    except Exception: pass
   else:raise AssertionError('Reload did not establish a fresh challenge')
   assert f.locator('#moves').inner_text()==saved_moves
   assert p.locator('#play-count').inner_text()=='1'
   move(f);p.wait_for_timeout(100);assert p.locator('#play-count').inner_text()=='2'

   for slug,start in [('illusion-breaker-ascension','#start'),('seven-gates-reborn','#play')]:
    f=load(slug);before=int(p.locator('#play-count').inner_text())
    assert p.locator('#metrics').is_checked();press(f.locator(start));p.wait_for_timeout(200)
    assert int(p.locator('#play-count').inner_text())==before+1
   press(p.locator('#metrics'));assert p.locator('#play-count').inner_text()=='0'
   assert p.evaluate('localStorage.length + sessionStorage.length')==0
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   assert not external and not errors and not c.cookies(),(external,errors,c.cookies())
   print(f'PASS {mobile=}: three cross-origin sandbox game handshakes, real input, default-off optional coarse events, nonce rejection, escaped brand, no outbound requests/cookies or host storage',flush=True)
   c.close()
  # Actual unauthorized parent receives a browser frame-ancestors block.
  context=browser.new_context();page=context.new_page();violations=[]
  page.on('console',lambda msg:violations.append(msg.text) if msg.type=='error' else None)
  page.goto(rogue_origin)
  page.wait_for_timeout(300)
  assert any('frame-ancestors' in msg for msg in violations),violations
  assert all(f.url!=game_origin+'/crystal-awakening/index.html' for f in page.frames)
  print('PASS unauthorized parent is blocked by game response frame-ancestors',flush=True)
  context.close();browser.close()
 for srv in (host,game,rogue):srv.shutdown()
