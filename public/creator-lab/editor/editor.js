import {freshProject,validateProject,duration,appendVisual,splitVisual,trimVisual,moveVisual,removeVisual,upsertOverlay,removeOverlay,upsertAudio,removeAudio,setAspect,createHistory} from './cut-core.js';
import {createCutRenderer} from './cut-render.js';
import {makeCutSfx,extractCutWaveform,estimateCutBeats} from './cut-sound.js';
import {inspectImage} from '../graphics-workflow-core.js';
const $=id=>document.getElementById(id), uid=prefix=>prefix+'-'+crypto.randomUUID(), round=x=>Math.round(x*1000)/1000, sizeMiB=x=>(x/1048576).toFixed(2)+' MiB', sec=x=>Number(x).toFixed(2)+' s';
const MOBILE=matchMedia('(max-width:700px)').matches||navigator.maxTouchPoints>1;
const MAX_ASSETS=12, MAX_ONE=(MOBILE?12:25)*1048576, MAX_ALL=(MOBILE?25:50)*1048576, MAX_CLIPS=MOBILE?6:8, MAX_PIXELS=4000000, MAX_SOURCE=MOBILE?60:120, MAX_JSON=128*1024;
$('media-limits').textContent='Maximum 12 files · '+(MAX_ONE/1048576)+' MiB each · '+(MAX_ALL/1048576)+' MiB total · '+MAX_CLIPS+' visual clips · '+MAX_PIXELS/1000000+' megapixels and '+MAX_SOURCE+'s per media source.';
const allowed=new Map([['image/png','image'],['image/jpeg','image'],['image/webp','image'],['video/mp4','video'],['video/webm','video'],['video/quicktime','video'],['audio/mpeg','audio'],['audio/wav','audio'],['audio/x-wav','audio'],['audio/ogg','audio'],['audio/mp4','audio'],['audio/x-m4a','audio']]);
const assets=new Map(),manifest=new Map();let history=createHistory(),selected='',playhead=0,exported=null,exportURL='',controller=null,busy=false,mediaPending=false,previewQueue=Promise.resolve(),previewGeneration=0,assetGeneration=0;
const say=s=>$('status').textContent=s;
const renderer=createCutRenderer({canvas:$('preview'),assets,onStatus:s=>say(s),onTime:t=>{playhead=round(t);setTime();}});
const proj=()=>history.current;
function setTime(){const d=duration(proj());playhead=Math.min(d,Math.max(0,playhead));$('seek').max=String(d);$('seek').value=String(playhead);$('time').textContent=playhead.toFixed(2)+' / '+d.toFixed(2)+' s';}
const needed=p=>new Set([...p.visuals,...p.audio].map(x=>x.assetId));
function missing(p=proj()){return[...needed(p)].filter(id=>!assets.has(id));}
function clearExport(){if(exportURL)URL.revokeObjectURL(exportURL);exportURL='';exported=null;$('rendered-video').pause();$('rendered-video').removeAttribute('src');$('rendered-video').load();$('rendered-video').hidden=true;$('download-video').disabled=true;}
function option(value,label){return new Option(label,value);}
function replaceSelect(el,choices,value){el.replaceChildren(...choices.map(([v,l])=>option(v,l)));if(choices.some(([v])=>v===value))el.value=value;}
function clip(){return proj().visuals.find(x=>x.id===selected);}
function showClip(){const c=clip();$('clip-in').value=String(c?.inPoint??0);$('clip-in').disabled=!c||c.kind==='image';$('clip-length').value=String(c?.duration??0);$('clip-speed').value=String(c?.speed??1);$('clip-speed').disabled=!c||c.kind==='image'||busy;$('clip-look').value=c?.colorLook??'none';$('clip-transition').value=c?.transition??'none';$('clip-look').disabled=!c||busy;$('clip-transition').disabled=!c||busy;for(const id of ['trim','split','move-left','move-right','remove-clip'])$(id).disabled=!c||busy;}
function showOverlay(){const o=proj().overlays.find(q=>q.id===$('overlay-select').value);$('overlay-text').value=o?.text??'';$('overlay-start').value=String(o?.start??Math.min(playhead,Math.max(0,duration(proj())-.1)));$('overlay-length').value=String(o?.duration??Math.min(2,Math.max(.1,duration(proj())-Number($('overlay-start').value))));$('overlay-preset').value=o?.preset??'caption';$('overlay-x').value=String(o?.x??.5);$('overlay-y').value=String(o?.y??.8);$('overlay-scale').value=String(o?.scale??1);$('overlay-style').value=o?.captionStyle??'pop';$('overlay-remove').disabled=!o||busy;}
function showAudio(){const a=proj().audio.find(q=>q.id===$('audio-select').value);if(a)$('audio-asset').value=a.assetId;$('audio-start').value=String(a?.start??Math.min(playhead,Math.max(0,duration(proj())-.1)));$('audio-length').value=String(a?.duration??Math.min(1,Math.max(.1,duration(proj())-Number($('audio-start').value))));$('audio-in').value=String(a?.inPoint??0);$('audio-volume').value=String(a?.volume??.6);$('audio-remove').disabled=!a||busy;}
function button(text,fn,disabled=false){const b=document.createElement('button');b.type='button';b.textContent=text;b.disabled=disabled;b.addEventListener('click',fn);return b;}
function refresh(){
 const p=proj(),miss=missing(p),has=Boolean(p.visuals.length),ready=has&&!miss.length&&!busy&&!mediaPending;
 $('aspect').value=p.aspect;
 if(!p.visuals.some(c=>c.id===selected))selected=p.visuals[0]?.id??'';
 replaceSelect($('clip-select'),p.visuals.map((c,i)=>[c.id,(i+1)+'. '+(manifest.get(c.assetId)?.name??'Media')+' · '+sec(c.duration)]),selected);
 $('track').replaceChildren(...p.visuals.map((c,i)=>{const b=button((i+1)+' · '+(manifest.get(c.assetId)?.name??'Media')+' | '+sec(c.duration),()=>{selected=c.id;$('clip-select').value=selected;showClip();seek(c.start);},busy);b.setAttribute('aria-pressed',String(selected===c.id));return b;}));
 if(!has)$('track').textContent='Visual track empty. Add an image or video from the media bin.';
 $('media-list').replaceChildren(...[...manifest.values()].map(m=>{const li=document.createElement('li');li.textContent=m.name+' · '+m.kind+' · '+sizeMiB(m.size)+(m.duration?(' · '+sec(m.duration)):'')+(assets.has(m.id)?' · linked':' · needs relink');if(assets.has(m.id)&&m.kind!=='audio')li.append(document.createElement('br'),button('＋ Add to timeline',()=>addClip(m),busy));if(assets.has(m.id)&&m.kind==='audio')li.append(document.createElement('br'),button('Download audio file',()=>saveBlob(assets.get(m.id).file,m.name),busy));return li;}));
 if(!manifest.size)$('media-list').textContent='No local media selected.';
 const previousOverlay=$('overlay-select').value, previousAudio=$('audio-select').value, previousAsset=$('audio-asset').value;
 replaceSelect($('overlay-select'),[['','New overlay'],...p.overlays.map((a,i)=>[a.id,(i+1)+'. '+a.text.slice(0,45)+' · '+sec(a.start)])],previousOverlay);
 replaceSelect($('audio-select'),[['','New audio cue'],...p.audio.map((a,i)=>[a.id,(i+1)+'. '+(manifest.get(a.assetId)?.name??'Audio')+' · '+sec(a.start)])],previousAudio);
 replaceSelect($('audio-asset'),[...manifest.values()].filter(m=>m.kind==='audio'&&assets.has(m.id)).map(m=>[m.id,m.name]),previousAsset);
 $('undo').disabled=busy||!history.canUndo();$('redo').disabled=busy||!history.canRedo();$('play').disabled=!ready;$('pause').disabled=!ready;$('seek').disabled=!ready;$('export-video').disabled=!ready;$('quality').querySelector('option[value="1080"]').disabled=MOBILE;if(MOBILE)$('quality').value='720';$('cancel-export').disabled=!controller;$('overlay-save').disabled=!has||busy;$('audio-save').disabled=!has||!$('audio-asset').options.length||busy;
 for(const id of ['media-input','import-project','save-project','reset','aspect','sfx-type','add-sfx'])$(id).disabled=busy||mediaPending;
 const videos=p.visuals.some(c=>c.kind==='video');$('mute-label').hidden=!videos;if(!videos)$('allow-muted').checked=false;
 setTime();showClip();showOverlay();showAudio();
}
function preview(){
 const current=proj(),token=++previewGeneration;
 renderer.pause();previewQueue=previewQueue.catch(()=>{}).then(async()=>{
  if(token!==previewGeneration)return;
  if(missing(current).length){const ctx=$('preview').getContext('2d');ctx.clearRect(0,0,$('preview').width,$('preview').height);say('Relink '+missing(current).length+' local media file(s) to preview or render.');return;}
  try{await renderer.load(current);if(token===previewGeneration&&current.visuals.length)await renderer.seek(playhead);}catch(e){say('Preview could not load: '+e.message);}
 });
 return previewQueue;
}
function boundProject(p){if(p.visuals.length>MAX_CLIPS)throw Error('Device limit is '+MAX_CLIPS+' visual clips.');return p;}
function apply(next,newSelected){boundProject(next);if(busy)throw Error('Wait for the active render.');history.apply(validateProject(next,manifest));if(newSelected!==undefined)selected=newSelected;clearExport();refresh();preview();}
function action(fn){try{fn();}catch(e){say(e.message);}}
function addClip(m){action(()=>{const remaining=round(60-duration(proj()));if(remaining<.1)throw Error('Timeline already at 60 seconds.');const id=uid('clip'),d=round(Math.min(remaining,m.kind==='image'?3:m.duration));apply(appendVisual(proj(),{id,assetId:m.id,duration:d,inPoint:0,speed:1,kind:m.kind,volume:0,colorLook:'none',transition:'none'},manifest),id);say('Visual clip added. Source video audio is muted.');});}
async function seek(value){playhead=round(value);setTime();if(missing().length||!proj().visuals.length)return;await previewQueue;try{await renderer.seek(playhead);}catch(e){say(e.message);}}
const hash=async f=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
function probe(f,kind){
 return new Promise((resolve,reject)=>{
  const u=URL.createObjectURL(f),media=kind==='image'?new Image():document.createElement(kind==='video'?'video':'audio');let timer;
  const done=(ok,data)=>{clearTimeout(timer);media.onload=media.onerror=media.onloadedmetadata=null;media.removeAttribute?.('src');URL.revokeObjectURL(u);ok?resolve(data):reject(Error('Browser could not decode the selected '+kind+' file or it exceeds device source duration/pixel limits.'));};
  timer=setTimeout(()=>done(false),10000);media.onerror=()=>done(false);
  if(kind==='image'){media.onload=()=>{const width=media.naturalWidth,height=media.naturalHeight;if(!width||!height||width>4096||height>4096||width*height>MAX_PIXELS)return done(false);done(true,{width,height});};}
  else {media.preload='metadata';media.onloadedmetadata=()=>{const d=round(media.duration);if(!Number.isFinite(d)||d<.1||d>MAX_SOURCE)return done(false);const width=media.videoWidth,height=media.videoHeight;if(kind==='video'&&(!width||!height||width>4096||height>4096||width*height>MAX_PIXELS))return done(false);done(true,kind==='video'?{duration:d,width,height}:{duration:d});};}
  media.src=u;
 });
}
async function addMedia(file,token=assetGeneration){
 if(!(file instanceof Blob)||!allowed.has(file.type)||file.size<1||file.size>MAX_ONE)throw Error('Choose a supported local media file within the device file limit.');
 const kind=allowed.get(file.type);if(kind==='image'){const info=inspectImage(await file.arrayBuffer(),file.type,MAX_PIXELS);if(info.width>4096||info.height>4096)throw Error('Image side exceeds 4096 pixels.');}const sha256=await hash(file);if(token!==assetGeneration)return;
 const existing=[...manifest.values()].find(m=>m.sha256===sha256&&m.kind===kind);
 if(existing&&assets.has(existing.id))throw Error('That exact file is already linked.');
 if(!existing&&manifest.size>=MAX_ASSETS)throw Error('Maximum 12 media files.');
 if(!existing&&[...manifest.values()].reduce((n,a)=>n+a.size,0)+file.size>MAX_ALL)throw Error('Device project byte limit reached.');
 const decoded=await probe(file,kind);if(token!==assetGeneration)return;
 if(existing&&(existing.size!==file.size||Math.abs((existing.duration??0)-(decoded.duration??0))>.02||existing.width!==decoded.width||existing.height!==decoded.height))throw Error('Media metadata does not match the saved fingerprint record.');
 const label=String(file.name??'Original generated sound').slice(0,120).replace(/[\u0000-\u001f\u007f]/g,'');
 const data=existing??{id:uid('asset'),kind,type:file.type,name:label||'Local media',sha256,size:file.size,...decoded};
 manifest.set(data.id,data);assets.set(data.id,{...data,file});refresh();preview();say(existing?'Saved media relinked.':'Local media added.');
}
$('media-input').addEventListener('change',async()=>{if(mediaPending||busy)return;mediaPending=true;const list=[...$('media-input').files],token=assetGeneration;$('media-input').value='';refresh();try{for(const f of list){try{await addMedia(f,token);}catch(e){say(e.message);}}}finally{mediaPending=false;refresh();}});
$('add-sfx').addEventListener('click',async()=>{if(mediaPending||busy)return;mediaPending=true;refresh();try{const fx=makeCutSfx({type:$('sfx-type').value});await addMedia(new File([fx.blob],fx.name,{type:'audio/wav'}));const peaks=extractCutWaveform(fx.pcm,24);$('sfx-peaks').replaceChildren(...Array.from(peaks,v=>{const m=document.createElement('meter');m.min=0;m.max=1;m.value=v;m.setAttribute('aria-label','Peak '+v.toFixed(2));return m;}));const beats=estimateCutBeats(fx.pcm);$('sfx-analysis').textContent='Generated '+fx.duration.toFixed(2)+'s sound effect · Approximate '+beats.markers.length+' transient marker(s). Not music beat synchronization.';}catch(e){say(e.message);}finally{mediaPending=false;refresh();}});
$('aspect').addEventListener('change',()=>action(()=>apply(setAspect(proj(),$('aspect').value,manifest))));
$('safe').addEventListener('change',()=>{$('safe-guides').hidden=!$('safe').checked;});
$('clip-select').addEventListener('change',()=>{selected=$('clip-select').value;refresh();});$('seek').addEventListener('input',()=>seek(Number($('seek').value)));
$('play').addEventListener('click',async()=>{try{await previewQueue;await renderer.play();}catch(e){say(e.message);}});$('pause').addEventListener('click',()=>renderer.pause());
$('trim').addEventListener('click',()=>action(()=>{const p=proj(),c=p.visuals.find(x=>x.id===selected);if(!c)throw Error('Choose a visual clip.');c.inPoint=Number($('clip-in').value);c.duration=Number($('clip-length').value);c.speed=Number($('clip-speed').value);c.colorLook=$('clip-look').value;c.transition=$('clip-transition').value;let offset=0;for(const v of p.visuals){v.start=round(offset);offset+=v.duration;}apply(validateProject(p,manifest));}));
$('split').addEventListener('click',()=>action(()=>apply(splitVisual(proj(),selected,playhead,manifest))));
$('move-left').addEventListener('click',()=>action(()=>apply(moveVisual(proj(),selected,proj().visuals.findIndex(c=>c.id===selected)-1,manifest))));
$('move-right').addEventListener('click',()=>action(()=>apply(moveVisual(proj(),selected,proj().visuals.findIndex(c=>c.id===selected)+1,manifest))));
$('remove-clip').addEventListener('click',()=>action(()=>apply(removeVisual(proj(),selected,manifest))));
$('undo').addEventListener('click',()=>action(()=>{history.undo();clearExport();refresh();preview();}));$('redo').addEventListener('click',()=>action(()=>{history.redo();clearExport();refresh();preview();}));
$('overlay-select').addEventListener('change',showOverlay);$('audio-select').addEventListener('change',showAudio);
$('overlay-save').addEventListener('click',()=>action(()=>{const cue={id:$('overlay-select').value||uid('text'),text:$('overlay-text').value,preset:$('overlay-preset').value,start:Number($('overlay-start').value),duration:Number($('overlay-length').value),x:Number($('overlay-x').value),y:Number($('overlay-y').value),scale:Number($('overlay-scale').value),captionStyle:$('overlay-style').value};apply(upsertOverlay(proj(),cue,manifest));$('overlay-select').value=cue.id;showOverlay();say('Local overlay ready.');}));
$('overlay-remove').addEventListener('click',()=>action(()=>apply(removeOverlay(proj(),$('overlay-select').value,manifest))));
$('audio-save').addEventListener('click',()=>action(()=>{const cue={id:$('audio-select').value||uid('audio'),assetId:$('audio-asset').value,start:Number($('audio-start').value),duration:Number($('audio-length').value),inPoint:Number($('audio-in').value),volume:Number($('audio-volume').value)};apply(upsertAudio(proj(),cue,manifest));$('audio-select').value=cue.id;showAudio();say('Local audio cue ready.');}));
$('audio-remove').addEventListener('click',()=>action(()=>apply(removeAudio(proj(),$('audio-select').value,manifest))));
function saveBlob(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
$('save-project').addEventListener('click',()=>action(()=>{const file={schema:'lityfied-cut-workspace/v1',project:validateProject(proj(),manifest),assets:[...manifest.values()]};saveBlob(new Blob([JSON.stringify(file)],{type:'application/json'}),'lityfied-cut-project.json');say('Project metadata saved locally, media files not included.');}));
function parseWorkspace(raw){
 if(!raw||raw.schema!=='lityfied-cut-workspace/v1'||!Array.isArray(raw.assets)||raw.assets.length>MAX_ASSETS)throw Error('Invalid or oversized cut workspace.');
 const map=new Map();let total=0;for(const m of raw.assets){
  if(!m||typeof m.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(m.id)||map.has(m.id)||!allowed.has(m.type)||m.kind!==allowed.get(m.type)||typeof m.name!=='string'||!m.name.trim()||m.name.length>120||/[\u0000-\u001f\u007f]/.test(m.name)||typeof m.sha256!=='string'||!/^[a-f0-9]{64}$/.test(m.sha256)||!Number.isInteger(m.size)||m.size<1||m.size>MAX_ONE)throw Error('Invalid media fingerprint record.');
  if(m.kind!=='image'&&(!Number.isFinite(m.duration)||m.duration<.1||m.duration>MAX_SOURCE))throw Error('Invalid saved media duration.');
  if(m.kind!=='audio'&&(!Number.isInteger(m.width)||!Number.isInteger(m.height)||m.width<1||m.height<1||m.width>4096||m.height>4096||m.width*m.height>MAX_PIXELS))throw Error('Invalid saved image/video size.');
  total+=m.size;if(total>MAX_ALL)throw Error('Saved asset list exceeds this device’s byte limit.');
  const clean={id:m.id,name:m.name,sha256:m.sha256,kind:m.kind,type:m.type,size:m.size,...(m.kind!=='image'?{duration:m.duration}:{}),...(m.kind!=='audio'?{width:m.width,height:m.height}:{})};map.set(m.id,clean);
 }
 return{map,project:boundProject(validateProject(raw.project,map))};
}
$('import-project').addEventListener('change',async()=>{const f=$('import-project').files[0];$('import-project').value='';if(!f)return;try{if(f.size>MAX_JSON)throw Error('Project JSON limited to 128 KiB.');const result=parseWorkspace(JSON.parse(await f.text()));assetGeneration++;assets.clear();manifest.clear();result.map.forEach((m,id)=>manifest.set(id,m));history=createHistory(result.project);selected='';playhead=0;clearExport();refresh();preview();say('Project opened. Choose exact original media files to relink by SHA-256.');}catch(e){say(e.message);}});
$('reset').addEventListener('click',()=>{assetGeneration++;assets.clear();manifest.clear();history=createHistory();selected='';playhead=0;clearExport();refresh();preview();say('Workspace reset. Nothing was secretly saved.');});
$('export-video').addEventListener('click',async()=>{
 if(controller||mediaPending||missing().length)return;
 if(proj().visuals.some(c=>c.kind==='video')&&!$('allow-muted').checked){say('Confirm that original video clip sound is muted before export.');return;}
 controller=new AbortController();busy=true;clearExport();refresh();$('progress').value=0;$('export-status').textContent='Rendering locally…';
 try{await previewQueue;exported=await renderer.exportVideo({format:$('format').value,quality:$('quality').value,allowMutedVideo:$('allow-muted').checked,signal:controller.signal,onProgress:p=>{$('progress').value=p<=1?p*100:p;}});exportURL=URL.createObjectURL(exported.blob);$('rendered-video').src=exportURL;$('rendered-video').hidden=false;$('download-video').disabled=false;$('progress').value=100;$('export-status').textContent='Actual '+String(exported.extension).replace(/^\./,'').toUpperCase()+' · '+exported.width+'×'+exported.height+' · '+sizeMiB(exported.blob.size)+(exported.reason?' · '+exported.reason:'');}
 catch(e){$('export-status').textContent='Render stopped: '+e.message;}finally{controller=null;busy=false;refresh();}
});
$('cancel-export').addEventListener('click',()=>controller?.abort());$('download-video').addEventListener('click',()=>{if(exported)saveBlob(exported.blob,'lityfied-cut.'+String(exported.extension).replace(/^\./,''));});
window.addEventListener('pagehide',()=>{assetGeneration++;controller?.abort();renderer.dispose();if(exportURL)URL.revokeObjectURL(exportURL);assets.clear();manifest.clear();});
refresh();preview();
