import {fresh,normalize,resizeSlides,design,validateAsset,fromDraft,zipPNGs} from './carousel-core.js';
import {dimensions,renderGraphic} from './graphics-workflow-core.js';
const $=id=>document.getElementById(id),canvas=$('preview'),ctx=canvas.getContext('2d',{alpha:false}),shared=['brand','brandPrimary','brandSecondary','palette','type','aspect','direction','layout'],nums=['x','y','zoom','darken'],copy=['title','body','cta'];
let project=fresh(),index=0,photo=null,logo=null,busy=false,ok=false;
const say=s=>$('status').textContent=s;
function inputs(disabled){for(const id of [...shared,...nums,...copy,'count','slide','photo','logo','clearPhoto','clearLogo','restore','rights','save'])$(id).disabled=disabled;$('export').disabled=disabled||!ok||!$('rights').checked;$('exportAll').disabled=disabled||!ok||!$('rights').checked||!project.slides.every(s=>s.title.trim());}
function fill(){
 for(const k of shared)$(k).value=project[k];for(const k of nums)$(k).value=project[k]*100;
 $('count').value=project.slides.length;$('slide').replaceChildren(...project.slides.map((s,i)=>new Option('Slide '+(i+1),String(i))));$('slide').value=index;
 for(const k of copy)$(k).value=project.slides[index][k];
 $('assetInfo').textContent=[project.photo?'Image: '+project.photo.name:'No image imported',project.logo?'Logo: '+project.logo.name:'No logo imported'].join(' · ');
}
function read(){for(const k of shared)project[k]=$(k).value;for(const k of nums)project[k]=Number($(k).value)/100;for(const k of copy)project.slides[index][k]=$(k).value;}
function preview(){try{read();$('progress').textContent=project.slides.filter(s=>s.title.trim()).length+' / '+project.slides.length+' slides have a headline · selected '+(index+1);const state=design(project,index),[w,h]=dimensions(state.aspect),scale=Math.min(1,640/Math.max(w,h));canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);ok=renderGraphic(ctx,canvas.width,canvas.height,state,photo,logo).ok;say(ok?'Preview ready. Native export '+w+' × '+h+' pixels.':'Text cannot fit safely. Shorten the copy or choose another format.');}
 catch(e){ok=false;ctx.clearRect(0,0,canvas.width,canvas.height);say(e.message);}inputs(busy);}
function lock(){busy=true;inputs(true)}
function unlock(){busy=false;inputs(false)}
function download(name,blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
function basename(){return (project.brand.replace(/[^a-z0-9_-]/gi,'-').slice(0,50)||'campaign')}
async function bitmap(asset,kind){if(!asset)return null;const {raw,header,type}=validateAsset(asset,kind),blob=new Blob([raw],{type});let decoded;
 if(typeof createImageBitmap==='function')decoded=await createImageBitmap(blob);else{const url=URL.createObjectURL(blob);try{decoded=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Image could not be decoded.'));im.src=url;})}finally{URL.revokeObjectURL(url)}}
 if(!((decoded.width===header.width&&decoded.height===header.height)||(decoded.width===header.height&&decoded.height===header.width))){decoded.close?.();throw Error('Decoded image dimensions mismatch.');}return decoded;
}
function base64(raw){let s='';for(let i=0;i<raw.length;i+=16384)s+=String.fromCharCode(...raw.subarray(i,i+16384));return btoa(s)}
async function upload(kind){if(busy)return;const f=$(kind).files?.[0];$(kind).value='';if(!f)return;lock();try{if(f.size<1||f.size>(kind==='photo'?2*1024*1024:512*1024))throw Error('Image file too large or empty.');const asset={name:f.name.slice(0,150),type:f.type,data:base64(new Uint8Array(await f.arrayBuffer()))};const im=await bitmap(asset,kind);if(kind==='photo'){photo?.close?.();photo=im;}else{logo?.close?.();logo=im;}project[kind]=asset;$('rights').checked=false;fill();preview();}catch(e){say(e.message)}finally{unlock()}}
for(const id of [...shared,...nums,...copy])$(id).addEventListener('input',preview);
$('slide').addEventListener('change',()=>{read();index=Number($('slide').value);fill();preview()});
$('count').addEventListener('change',()=>{read();const n=Number($('count').value);if(n<project.slides.length&&project.slides.slice(n).some(s=>s.title||s.body||s.cta)&&!confirm('Remove the last slide(s) and their copy?')){$('count').value=project.slides.length;return;}project.slides=resizeSlides(project,n);index=Math.min(index,n-1);fill();preview()});
$('rights').addEventListener('change',()=>inputs(busy));$('photo').onchange=()=>upload('photo');$('logo').onchange=()=>upload('logo');
$('clearPhoto').onclick=()=>{photo?.close?.();photo=null;project.photo=null;fill();preview()};$('clearLogo').onclick=()=>{logo?.close?.();logo=null;project.logo=null;fill();preview()};
$('export').onclick=async()=>{if(busy||!$('rights').checked)return;lock();let c;try{read();const state=design(project,index),[w,h]=dimensions(state.aspect);c=document.createElement('canvas');c.width=w;c.height=h;if(!renderGraphic(c.getContext('2d',{alpha:false}),w,h,state,photo,logo).ok)throw Error('Text cannot fit export dimensions.');const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG export failed.')),'image/png'));download(basename()+'-slide-'+String(index+1).padStart(2,'0')+'-'+w+'x'+h+'.png',blob);say('Downloaded slide '+(index+1)+' · '+w+' × '+h+' native PNG.');}catch(e){say(e.message)}finally{if(c)c.width=c.height=1;unlock()}};
$('exportAll').onclick=async()=>{
 if(busy||!$('rights').checked)return;lock();let c;
 try{read();const verified=normalize(project,{validateAssets:false}),files=[];let bytes=0;
  for(let i=0;i<verified.slides.length;i++){
   const state=design(verified,i),[w,h]=dimensions(state.aspect);c=document.createElement('canvas');c.width=w;c.height=h;
   if(!renderGraphic(c.getContext('2d',{alpha:false}),w,h,state,photo,logo).ok)throw Error('Slide '+(i+1)+' text cannot fit. Edit the slide before exporting.');
   const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG export failed.')),'image/png'));c.width=c.height=1;c=null;
   bytes+=blob.size;if(bytes>32*1024*1024)throw Error('Campaign ZIP is too large; export slides individually.');
   files.push({name:basename()+'-slide-'+String(i+1).padStart(2,'0')+'-'+w+'x'+h+'.png',bytes:new Uint8Array(await blob.arrayBuffer())});say('Rendering slide '+(i+1)+' of '+verified.slides.length+'…');
   await new Promise(r=>setTimeout(r,0));
  }
  download(basename()+'-campaign.zip',new Blob(zipPNGs(files),{type:'application/zip'}));say('Downloaded '+files.length+' native PNGs in a single campaign ZIP. No watermark.');
 }catch(e){say(e.message)}finally{if(c)c.width=c.height=1;unlock()}
};
$('save').onclick=()=>{if(busy)return;try{read();const saved=normalize(project,{validateAssets:false});download(basename()+'.campaign.json',new Blob([JSON.stringify(saved)],{type:'application/json'}));say('Downloaded private campaign JSON with uploaded assets.');}catch(e){say(e.message)}};
$('restore').onchange=async()=>{if(busy)return;const f=$('restore').files?.[0];$('restore').value='';if(!f)return;lock();let p=null,l=null;try{if(f.size<1||f.size>4*1024*1024)throw Error('Campaign JSON exceeds 4 MB or is empty.');const raw=JSON.parse(await f.text()),importDraft=raw?.schema!=='lityfied-campaign-carousel',next=importDraft?fromDraft(raw):normalize(raw,{validateAssets:false});p=await bitmap(next.photo,'photo');l=await bitmap(next.logo,'logo');photo?.close?.();logo?.close?.();photo=p;p=null;logo=l;l=null;project=next;index=0;$('rights').checked=false;fill();preview();say(importDraft?'Brand/campaign draft imported locally. Review imported copy and colors, choose a base palette and complete blank slides. No source artwork imported.':'Private campaign restored locally. Reconfirm artwork rights before exporting PNGs.');}catch(e){p?.close?.();l?.close?.();say(e.message)}finally{unlock()}};
fill();preview();
