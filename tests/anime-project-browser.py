"""Actual local storage, upload sanitization, export/import and cleanup on desktop/mobile Chromium."""
from pathlib import Path
from functools import partial
from threading import Thread
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]/'public'
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
 def do_GET(self):
  if self.path=='/test-storage':
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html><title>Local storage fixture</title>');return
  super().do_GET()
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));Thread(target=srv.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{srv.server_port}'
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 for mobile in [False,True]:
  ctx=browser.new_context(viewport={'width':390 if mobile else 1280,'height':844},is_mobile=mobile,has_touch=mobile);page=ctx.new_page();outside=[];errors=[]
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else (outside.append(r.request.url),r.abort()))
  page.on('pageerror',lambda e:errors.append(str(e)));page.goto(base+'/test-storage')
  result=page.evaluate('''async()=>{const m=await import('/universe/anime-studio/project.mjs');window.project=m;const fails=async f=>{try{await f();return false;}catch{return true;}};let c=document.createElement('canvas');c.width=2;c.height=1;const x=c.getContext('2d');x.fillStyle='#00ff00';x.fillRect(0,0,1,1);x.fillStyle='#ff0000';x.fillRect(1,0,1,1);const png=await new Promise(r=>c.toBlob(r,'image/png'));const f=new File([png],'cast.png',{type:'image/png'});if(!await fails(()=>m.saveAsset(f,{keyMode:'chroma'})))throw Error('missing rights accepted');if(!await fails(()=>m.saveAsset(new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'],'bad.png',{type:'image/png'}),{rightsConfirmed:true})))throw Error('SVG accepted');if(!await fails(()=>m.saveAsset(new File([png],'bad.jpg',{type:'image/jpeg'}),{rightsConfirmed:true})))throw Error('MIME mismatch accepted');if(!await fails(()=>m.saveAsset(new Blob([new Uint8Array(m.LIMITS.fileBytes+1)]),{rightsConfirmed:true})))throw Error('oversize accepted');const asset=await m.saveAsset(f,{keyMode:'chroma',name:'Cutout',rightsConfirmed:true});x.clearRect(0,0,2,1);x.drawImage(asset.image,0,0);const rgba=[...x.getImageData(0,0,2,1).data];asset.image.close?.();if(rgba[3]!==0||rgba[7]!==255||rgba[4]!==255)throw Error('chroma failed '+rgba);let project=m.defaultProject();project.title='Local fixture';project.scenes[0].cast[0].assetId=asset.id;project.scenes[0].dialogue='Private test only';await m.saveDraft(project);if(!await fails(()=>m.deleteAsset(asset.id)))throw Error('deleted referenced asset');if(!await fails(()=>m.clearAssets()))throw Error('cleared referenced asset');const exported=m.exportProject(project);if(!await fails(()=>m.importProject(exported,new Map())))throw Error('missing import accepted');return {id:asset.id,exported,rgba};}''')
  page.reload();proof=page.evaluate('''async({id,exported})=>{const m=await import('/universe/anime-studio/project.mjs');const p=await m.loadDraft(),assets=await m.loadAssets();if(p.title!=='Local fixture'||assets.size!==1||!assets.has(id)||m.exportProject(p)!==exported||m.importProject(exported,assets).scenes[0].cast[0].assetId!==id)throw Error('reload/export mismatch');for(const a of assets.values())a.image.close?.();await m.clearDraft();await m.deleteAsset(id);if(await m.loadDraft()!==null||(await m.loadAssets()).size!==0)throw Error('cleanup failed');const c=document.createElement('canvas');c.width=2;c.height=1;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,1,1);x.fillStyle='#000';x.fillRect(1,0,1,1);const f=new File([await new Promise(r=>c.toBlob(r,'image/png'))],'cast.png',{type:'image/png'});for(let i=0;i<m.LIMITS.assets;i++){const a=await m.saveAsset(f,{keyMode:'luminance',rightsConfirmed:true});if(i===0){x.clearRect(0,0,2,1);x.drawImage(a.image,0,0);if(x.getImageData(0,0,2,1).data[3]!==0||x.getImageData(0,0,2,1).data[7]!==255)throw Error('luminance key failed');}a.image.close?.();}let full=false;try{await m.saveAsset(f,{rightsConfirmed:true});}catch{full=true;}if(!full)throw Error('locker overfill accepted');await m.clearAssets();return {empty:await m.loadDraft()===null&&(await m.loadAssets()).size===0,localOnly:localStorage.length===0&&sessionStorage.length===0};}''',result)
  assert proof=={'empty':True,'localOnly':True},proof;assert not outside and not errors,(outside,errors);ctx.close();print(('mobile' if mobile else 'desktop')+' PASS local rights gate, PNG pixels, MIME/SVG/size rejection, export/reload/clear, referenced-asset protections, 12-asset cap, no outside requests')
 browser.close()
srv.shutdown()
