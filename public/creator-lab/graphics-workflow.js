import {dimensions,validateDesign,renderGraphic,inspectImage} from './graphics-workflow-core.js';
const get=id=>document.getElementById(id),cv=get('canvas'),ctx=cv.getContext('2d',{alpha:false}),status=get('status');
let photo=null,logo=null,photoName='',logoName='',busy=false,loading=0,tokenPhoto=0,tokenLogo=0,previewId=0,lastOk=false;
const mobile=()=>matchMedia('(max-width:730px)').matches||matchMedia('(pointer:coarse) and (max-width:1024px)').matches||(Number.isFinite(navigator.deviceMemory)&&navigator.deviceMemory<4);
function read(){return validateDesign({title:get('title').value,subtitle:get('subtitle').value,brand:get('brand').value,aspect:get('aspect').value,quality:get('quality').value,layout:get('layout').value,type:get('type').value,palette:get('palette').value,direction:get('direction').value,fit:get('fit').value,zoom:Number(get('zoom').value)/100,x:Number(get('x').value)/100,y:Number(get('y').value)/100,darken:Number(get('darken').value)/100});}
function say(s){status.textContent=s;}
function controls(){get('download').disabled=busy||loading>0||!lastOk||!get('rights').checked;for(const id of ['photo','logo','clear-photo','clear-logo','reset'])get(id).disabled=busy;}
function effective(s){return s.quality==='high'&&mobile()?'base':s.quality;}
function update(){
 cancelAnimationFrame(previewId);previewId=requestAnimationFrame(()=>{try{
  const s=read(),q=effective(s),[w,h]=dimensions(s.aspect,q),ratio=Math.min(1,840/Math.max(w,h));
  cv.width=Math.round(w*ratio);cv.height=Math.round(h*ratio);
  const data=renderGraphic(ctx,cv.width,cv.height,s,photo,logo);
  lastOk=data.ok;cv.setAttribute('aria-label','Graphic preview: '+s.title);
  get('dims').textContent=w+' × '+h+' export';
  get('image-info').textContent=[photo?photoName+' · '+photo.width+' × '+photo.height+' source':'No imported artwork · original procedural background',logo?'Logo: '+logoName+' · '+logo.width+' × '+logo.height:'No imported logo'].join(' | ');
  if(!data.ok)say('Text does not fit safely at a readable size. Shorten the copy or choose a wider layout before exporting.');
  else if(q!==s.quality)say('Extra-large export is disabled on smaller/touch-first or low-memory devices. Native '+w+' × '+h+' export is available.');
  else say('Preview ready. Export will use native '+w+' × '+h+' pixels. Review wrapping, legibility and image crop.');
 }catch(e){lastOk=false;ctx.clearRect(0,0,cv.width,cv.height);say(e.message);}finally{controls();}});
}
const ids=['layout','aspect','quality','type','palette','direction','brand','title','subtitle','fit','zoom','x','y','darken'];
for(const id of ids)get(id).addEventListener('input',update);
get('rights').addEventListener('change',controls);window.addEventListener('resize',update);
const allowed=['image/png','image/jpeg','image/webp'];
async function decode(f,kind){
 const max=kind==='photo'?8*1024*1024:3*1024*1024,pixels=kind==='photo'?12000000:4000000;
 if(!f||!allowed.includes(f.type)||f.size<=0||f.size>max)throw Error('Select a supported non-empty PNG, JPEG or WebP within the file limit.');
 const header=inspectImage(await f.arrayBuffer(),f.type,pixels);
 let next;
 if(typeof createImageBitmap==='function'){next=await createImageBitmap(f);}
 else{
  const u=URL.createObjectURL(f);try{next=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Image could not be decoded.'));im.src=u;});}finally{URL.revokeObjectURL(u);}
 }
 if(!((next.width===header.width&&next.height===header.height)||(next.width===header.height&&next.height===header.width))||next.width>8192||next.height>8192||next.width*next.height>pixels){next.close?.();throw Error('Image exceeds the local safe pixel limit. Resize it and try again.');}
 return next;
}
async function upload(kind){
 if(busy)return;
 const el=get(kind),f=el.files?.[0];el.value='';if(!f)return;const token=kind==='photo'?++tokenPhoto:++tokenLogo;loading++;controls();say('Decoding locally…');
 try{const next=await decode(f,kind);if(token!==(kind==='photo'?tokenPhoto:tokenLogo)){next.close?.();return;}
 if(kind==='photo'){photo?.close?.();photo=next;photoName=f.name;}else{logo?.close?.();logo=next;logoName=f.name;}get('rights').checked=false;update();
 }catch(e){say(e.message||'Image could not be decoded.');}finally{loading--;controls();}
}
get('photo').addEventListener('change',()=>upload('photo'));get('logo').addEventListener('change',()=>upload('logo'));
function clear(kind){if(kind==='photo'){tokenPhoto++;photo?.close?.();photo=null;photoName='';}else{tokenLogo++;logo?.close?.();logo=null;logoName='';}get(kind).value='';update();}
get('clear-photo').onclick=()=>clear('photo');get('clear-logo').onclick=()=>clear('logo');
get('reset').onclick=()=>{if(!confirm('Reset the design and remove your local media? Nothing is saved.'))return;clear('photo');clear('logo');const v={title:'Original worlds.',subtitle:'Films · animation · interactive stories',brand:'Lityfied Studio',layout:'thumbnail',aspect:'16:9',quality:'base',type:'bold',palette:'violet',direction:'auto',zoom:100,x:50,y:50,darken:15,fit:'cover'};for(const [id,val]of Object.entries(v))get(id).value=val;get('rights').checked=false;update();};
get('download').onclick=async()=>{
 if(busy||loading||!get('rights').checked)return;
 busy=true;controls();let output=null;
 try{
  const s=read(),q=effective(s),[w,h]=dimensions(s.aspect,q);say('Rendering native '+w+' × '+h+' PNG locally…');
  // Distinct native composition, not an upscale of the low-resolution preview.
  output=document.createElement('canvas');output.width=w;output.height=h;
  const native=output.getContext('2d',{alpha:false});if(!native)throw Error('This browser could not allocate the requested canvas.');
  const data=renderGraphic(native,w,h,s,photo,logo,{qualityLabel:q});
  if(!data.ok)throw Error('Text does not fit safely at native resolution. Shorten the copy.');
  const blob=await new Promise((resolve,reject)=>output.toBlob(b=>b?resolve(b):reject(Error('PNG encoding failed on this device. Choose standard resolution.')),'image/png'));
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.download='lityfied-graphic-'+w+'x'+h+'.png';a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  say('PNG downloaded · '+w+' × '+h+' · '+Math.max(1,Math.round(blob.size/1024))+' KB. '+(q!==s.quality?'Native standard fallback used. ':'')+(data.photoScale>1.01?'Imported artwork was enlarged; review its source quality. ':'')+'No added watermark. Review before publishing.');
 }catch(e){say(e.message||'Export failed. Try standard resolution.');}finally{if(output){output.width=1;output.height=1;}busy=false;controls();}
};
update();
