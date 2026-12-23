"""Actual local 3D rendering and native animated GLB export proof."""
import functools,http.server,json,os,pathlib,struct,tempfile,threading
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
BASE=pathlib.Path(os.environ.get('LITYFIED_PUBLIC_BASE',str(ROOT/'public')))
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  self.send_header('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()')
  super().end_headers()
 def translate_path(self,p):
  if p.split('?',1)[0]=='/ai-studio/studio.css':
   return str(BASE/'ai-studio/studio.css')
  return super().translate_path(p)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as p,tempfile.TemporaryDirectory() as td:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  for width in (390,1440):
   ctx=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True)
   requests=[];errors=[]
   def route(r):
    requests.append((r.request.method,r.request.url))
    if r.request.method=='GET' and r.request.url.startswith(base):r.continue_()
    else:r.abort()
   ctx.route('**/*',route)
   page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   resp=page.goto(base+'/ai-studio/scene-3d.html',wait_until='networkidle')
   assert 'camera=()' in resp.headers['permissions-policy']
   assert page.evaluate("document.featurePolicy ? !document.featurePolicy.allowsFeature('camera') : true")
   page.get_by_text('Live WebGL 3D scene ready.',exact=False).wait_for()
   canvas=page.locator('canvas')
   gl=canvas.evaluate("(c)=>c.getContext('webgl2')?.getParameter(c.getContext('webgl2').VERSION)")
   assert gl and 'WebGL 2' in gl, gl
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   count=len(requests)
   snap=canvas.screenshot()
   page.get_by_role('button',name='Signal gesture preset').click()
   page.get_by_role('button',name='Play 3D animation').click()
   page.wait_for_timeout(650)
   moved=canvas.screenshot()
   assert snap!=moved,'Animated rendering did not change'
   page.get_by_role('button',name='Pause animation').click()
   # Add a real editable pose at one more distinct keyframe.
   angle=page.get_by_role('slider',name='Left arm angle')
   angle.focus();angle.press('End')
   page.get_by_label('Keyframe time in seconds').fill('4')
   page.get_by_role('button',name='Save current pose at time').click()
   page.get_by_text('Pose saved at 4 seconds.').wait_for()
   with page.expect_download(timeout=30000) as d:page.get_by_role('button',name='Export animated GLB').click()
   out=pathlib.Path(td)/f'scout-{width}.glb';d.value.save_as(out);data=out.read_bytes()
   assert data[:4]==b'glTF' and struct.unpack_from('<II',data,4)==(2,len(data))
   n,kind=struct.unpack_from('<II',data,12);assert kind==0x4e4f534a;doc=json.loads(data[20:20+n])
   names={node.get('name') for node in doc['nodes']}
   assert {'LeftArm','RightArm','LeftLeg','RightLeg','Head','LanternScoutDemo'}<=names
   assert len(doc['meshes'])>=9 and len(doc['animations'])==1
   animation=doc['animations'][0];assert len(animation['channels'])==5
   assert {x['target']['path'] for x in animation['channels']}=={'rotation'}
   assert all(doc['accessors'][s['input']]['max'][0]==4 for s in animation['samplers'])
   assert struct.unpack_from('<II',data,20+n)[1]==0x004e4942
   with page.expect_download() as d:page.get_by_role('button',name='Download keyframes JSON').click()
   jf=pathlib.Path(td)/f'keys-{width}.json';d.value.save_as(jf)
   assert json.loads(jf.read_text())['frames'][-1]['time']==4
   page.get_by_label('Import local keyframes JSON').set_input_files(str(jf))
   page.get_by_text('Local keyframes imported.').wait_for()
   assert len(requests)==count and all(m=='GET' and u.startswith(base) for m,u in requests)
   assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
   assert not errors,errors
   print(f'PASS {width}px: {gl}; actual changing rendered canvas, GLB {len(data)} bytes, {len(doc["meshes"])} meshes, 5 rotation tracks, 4s editable motion, JSON round trip, no post-load requests or storage.')
   ctx.close()
  browser.close()
finally:server.shutdown()
