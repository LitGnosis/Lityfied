"""Real browser shader/composition fixture; no external assets/audio/network."""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import os,json
ROOT=Path(__file__).resolve().parents[1]/'public'
class H(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none';script-src 'self';style-src 'self';img-src 'self' blob: data:;media-src 'self' blob:;connect-src 'self';worker-src 'none';object-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'")
  super().end_headers()
 def do_GET(self):
  if self.path=='/fixture':
   data=b'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Anime render QA fixture</title><canvas id="preview"></canvas>'
   self.send_response(200);self.send_header('Content-Type','text/html');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  super().do_GET()
 def log_message(self,*args):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=ROOT));Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_port}'
exercise="""async ({mobile})=>{
 const {createRenderer,BUILTIN_CAST}=await import('/universe/anime-studio/renderer.mjs');
 const out=document.getElementById('preview');out.width=mobile?360:640;out.height=mobile?640:360;
 const check=(yes,label)=>{if(!yes)throw Error(label)};
 const pixels=canvas=>canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
 const sig=canvas=>{let n=2166136261;for(const x of pixels(canvas)){n^=x;n=Math.imul(n,16777619);}return n>>>0;};
 const encode=async canvas=>{const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));const image=await createImageBitmap(blob);const out={size:blob.size,width:image.width,height:image.height};image.close();return out;};
 const renderer=createRenderer(out),make=(preset='clean')=>({aspect:mobile?'9:16':'16:9',preset});
 const scene={background:'rooftop',layout:'single',cast:[{id:'kael',assetId:'builtin-kael',x:.35,y:.60,scale:1,flip:false},{id:'lyra',assetId:'builtin-lyra',x:.70,y:.60,scale:.93,flip:true}],speaker:'kael',dialogue:'The signal is within reach.',bubble:'speech',sticker:'spark',effect:'aura'};
 check(BUILTIN_CAST.length===5,'five code-native cast records');
 let result=renderer.draw({time:.25,scene,project:make('clean')});check(renderer.mode==='webgl2','real WebGL2 renderer unavailable');check(result.mode==='webgl2','render returned shader');
 const clean=sig(out),encoded=await encode(out);check(encoded.width===out.width&&encoded.height===out.height&&encoded.size>5000,'actual exported PNG decodes');
 renderer.draw({time:.25,scene,project:make('cel')});const cel=sig(out);
 renderer.draw({time:.25,scene,project:make('painterly')});const painter=sig(out);
 check(new Set([clean,cel,painter]).size===3,'actual shader style outputs distinct');
 renderer.draw({time:1.1,scene,project:make('painterly')});const moved=sig(out);check(moved!==painter,'real animated motion');
 const alternate=[];
 for(const background of ['rooftop','dojo','alley','valley']){renderer.draw({time:.6,scene:{...scene,background},project:make()});alternate.push(sig(out));}
 check(new Set(alternate).size===4,'all four distinct backgrounds');
 const effects=[];for(const effect of ['none','aura','impact','flash']){renderer.draw({time:.35,scene:{...scene,effect},project:make('cel')});effects.push(sig(out));}check(new Set(effects).size===4,'all effect graphics alter actual rendered pixels');
 renderer.draw({time:.4,scene:{...scene,layout:'split3',cast:[...scene.cast,{id:'broker',assetId:'builtin-broker',x:.5,y:.6,scale:1}],effect:'impact',bubble:'shout'},project:make('cel')});const split=sig(out);check(!alternate.includes(split),'split composite and animated impact');
 const asset=document.createElement('canvas');asset.width=96;asset.height=96;const art=asset.getContext('2d');art.clearRect(0,0,96,96);art.fillStyle='#ff0000';art.fillRect(12,12,72,72);
 const assetScene={background:'valley',layout:'single',cast:[{id:'local',assetId:'local-fixture',x:.5,y:.5,scale:.8}],bubble:'none',effect:'none',sticker:'none'};
 renderer.draw({time:0,scene:assetScene,project:make('clean'),assets:new Map([['local-fixture',asset]])});
 const mid=out.getContext('2d').getImageData(Math.floor(out.width/2),Math.floor(out.height/2),1,1).data;
 check(mid[0]>240&&mid[1]<15&&mid[2]<15,'provided CanvasImageSource composited');
 // Same clean frame rendered in independent Canvas2D fallback, checks
 // texture upload orientation and output similarity, not mere mode text.
 const fallback=document.createElement('canvas');fallback.width=out.width;fallback.height=out.height;
 const r2=createRenderer(fallback,{forceCanvas2D:true});check(r2.mode==='canvas2d','2D fallback mode');
 const bare={background:'rooftop',layout:'single',cast:[],bubble:'none',effect:'none',sticker:'none'};
 renderer.draw({time:0,scene:bare,project:make('clean')});r2.draw({time:0,scene:bare,project:make('clean')});
 const a=pixels(out),b=pixels(fallback);let delta=0,verticalFlip=0;
 for(let y=0;y<out.height;y++)for(let x=0;x<out.width;x++){let i=(y*out.width+x)*4,j=((out.height-y-1)*out.width+x)*4;for(let c=0;c<3;c++){delta+=Math.abs(a[i+c]-b[i+c]);verticalFlip+=Math.abs(a[i+c]-b[j+c]);}}
 const avg=delta/(out.width*out.height*3),flipped=verticalFlip/(out.width*out.height*3);check(avg<7&&avg<flipped,'shader output is upright and close to clean composition');
 const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:old.call(this,type,...args)};
 const disabled=document.createElement('canvas');disabled.width=out.width;disabled.height=out.height;const disabledRenderer=createRenderer(disabled);
 HTMLCanvasElement.prototype.getContext=old;check(disabledRenderer.mode==='canvas2d','actual unavailable WebGL2 graceful fallback');disabledRenderer.draw({time:.5,scene:{...scene,background:'dojo'},project:make('painterly')});check((await encode(disabled)).size>5000,'fallback image decodes');
 // Keep a representative polished split render in the visible output.
 renderer.draw({time:.45,scene:{...scene,background:mobile?'valley':'alley',layout:mobile?'split2':'single',bubble:'thought',sticker:'star',effect:'aura'},project:make('painterly')});
 const final=await encode(out);r2.dispose();disabledRenderer.dispose();renderer.dispose();check(renderer.draw({})===null,'disposed renderer inert');
 return {mode:result.mode,encoded,styleHashes:[clean,cel,painter],animatedHash:moved,backgroundHashes:alternate,effectHashes:effects,splitHash:split,assetPixel:[...mid],cleanDelta:avg,verticalFlipDelta:flipped,fallback:'decoded',final};
}"""
reduced="""async ()=>{const {createRenderer}=await import('/universe/anime-studio/renderer.mjs');const c=document.getElementById('preview');c.width=400;c.height=225;const r=createRenderer(c,{forceCanvas2D:true});const scene={background:'alley',cast:[{id:'kael',assetId:'builtin-kael',x:.5,y:.6}],speaker:'kael',dialogue:'Steady.',bubble:'speech',sticker:'spark',effect:'flash'};const state={scene,project:{aspect:'16:9',preset:'cel'}};r.draw({...state,time:0});const a=c.toDataURL();r.draw({...state,time:.4});const b=c.toDataURL();r.dispose();return a===b;}"""
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  for mobile in (False,True):
   context=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844 if mobile else 800},is_mobile=mobile,has_touch=mobile)
   page=context.new_page();errors=[];outside=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:outside.append(r.url) if not r.url.startswith(origin) else None)
   page.goto(origin+'/fixture');result=page.evaluate(exercise,{'mobile':mobile});assert not errors and not outside,(errors,outside)
   if os.environ.get('ANIME_RENDER_SCREENSHOTS'):page.locator('#preview').screenshot(path='/tmp/lityfied-anime-renderer/'+('mobile' if mobile else 'desktop')+'.png')
   print('PASS', 'mobile' if mobile else 'desktop',json.dumps(result));context.close()
  page=browser.new_page(reduced_motion='reduce');page.goto(origin+'/fixture');assert page.evaluate(reduced);print('PASS reduced motion freezes animation and suppresses flash');page.close();browser.close()
finally:srv.shutdown()
