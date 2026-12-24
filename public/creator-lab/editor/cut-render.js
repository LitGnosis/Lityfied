/* Real owner-local Canvas playback and MediaRecorder export. No network/inference/transcoder. */
import { validateProject, duration } from './cut-core.js';
import {drawCaption,colorFilter,drawTransition} from './cut-presets.js';

const MiB=1024*1024, TRANSITION=.25;
const mobileDevice=()=>matchMedia('(max-width: 730px)').matches||matchMedia('(pointer: coarse) and (max-width:1024px)').matches||(Number.isFinite(navigator.deviceMemory)&&navigator.deviceMemory<4);
const limits=()=>mobileDevice()?{videos:6,total:25*MiB,file:12*MiB,audioBytes:40*MiB,audioSeconds:90,sourceSeconds:60,audioAssets:6}:{videos:8,total:50*MiB,file:25*MiB,audioBytes:80*MiB,audioSeconds:180,sourceSeconds:120,audioAssets:8};
const withinVisual=(w,h)=>Number.isFinite(w)&&Number.isFinite(h)&&w>0&&h>0&&Math.max(w,h)<=4096&&w*h<=4_000_000;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const abortError=()=>new DOMException('Export cancelled. No partial file was offered.','AbortError');
export function cutDimensions(aspect,quality='720'){
 const short=quality==='1080'?1080:720, long=short*16/9;
 // All output dimensions even for native H.264.
 if(aspect==='9:16')return [short,long];
 if(aspect==='1:1')return [short,short];
 if(aspect==='4:5')return [short,short*5/4];
 return [long,short];
}
export function cutRecordingFormat(preferred,hasAudio,supported){
 const webm=['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm'].find(supported);
 const mp4=(hasAudio?['video/mp4;codecs=avc1,mp4a.40.2','video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4;codecs=avc1.42E01E,mp4a.40.2']:['video/mp4;codecs=avc1','video/mp4;codecs=avc1.640028','video/mp4;codecs=avc1.42E01E']).find(supported);
 if(preferred!=='webm'&&mp4)return {mime:mp4,extension:'mp4',label:'MP4',reason:''};
 if(webm)return {mime:webm,extension:'webm',label:'WebM',reason:preferred==='webm'?'':hasAudio?'Native H.264/AAC unavailable; selected audio retained in WebM.':'Native H.264 MP4 unavailable; WebM selected.'};
 if(mp4)return {mime:mp4,extension:'mp4',label:'MP4',reason:'Native WebM unavailable; MP4 selected.'};
 return null;
}
function mediaWait(el,event,timeout=8000){
 return new Promise((resolve,reject)=>{
  let timer;
  function clean(){clearTimeout(timer);el.removeEventListener(event,okay);el.removeEventListener('error',fail)}
  function okay(){clean();resolve()}
  function fail(){clean();reject(Error('Unable to decode local media. Check file format or retry.'))}
  el.addEventListener(event,okay,{once:true});el.addEventListener('error',fail,{once:true});
  timer=setTimeout(fail,timeout);
 });
}
async function seekVideo(v,t){
 t=clamp(t,0,Math.max(0,v.duration-.001));
 if(Math.abs(v.currentTime-t)<.01&&v.readyState>=2&&!v.seeking)return;
 const wait=mediaWait(v,'seeked');
 v.currentTime=t;
 await wait;
 assert(v.readyState>=2,'Local video frame could not be decoded.');
}
function clipAt(p,t){
 const seconds=duration(p);t=clamp(t,0,Math.max(0,seconds-.001));
 const index=p.visuals.findIndex(c=>t>=c.start-1e-7&&t<c.start+c.duration-1e-7);
 return {index:index<0?p.visuals.length-1:index,t};
}
function profile(requested,format){
 let reason='';
 if(requested==='1080'){
  if(matchMedia('(max-width: 730px)').matches||matchMedia('(pointer: coarse) and (max-width:1024px)').matches)reason='Small or touch-first viewport; 720 output.';
  else if(Number.isFinite(navigator.deviceMemory)&&navigator.deviceMemory<4)reason='Reported memory below 4GB; 720 output.';
  else if(format.extension==='webm'&&!format.mime.includes('vp8'))reason='HD VP8 encoder unavailable; 720 output.';
 }
 return {quality:requested==='1080'&&!reason?'1080':'720',fps:requested==='1080'&&!reason?12:24,reason};
}
function localAsset(assets,id){
 const a=assets.get(id);
 assert(a?.file instanceof Blob,'Local source file is missing; reselect it before preview/export.');
 assert(a.file.size>0&&a.file.size<=limits().file,'Local source exceeds the '+limits().file/MiB+'MiB per-file limit.');
 const allowed=a.kind==='image'?/^image\/(png|jpeg|webp)$/:a.kind==='video'?/^video\/(mp4|webm|quicktime|x-m4v)$/:/^audio\/(wav|x-wav|wave|mpeg|mp3|ogg|webm|aac|mp4|x-m4a|flac)$/;
 assert(allowed.test(a.file.type),'Unsupported local media type. Use PNG/JPEG/WebP, MP4/WebM, or common local audio.');
 return a;
}
function cleanMedia(list){
 for(const item of list){
  if(item.video){item.video.pause();item.video.removeAttribute('src');item.video.load();}
  URL.revokeObjectURL(item.url);
 }
}
async function prepareVisuals(p,assets){
 const items=[];
 try{
  for(const clip of [...p.visuals,...p.layers.map(c=>({...c,kind:'image'}))]){
   const a=localAsset(assets,clip.assetId), url=URL.createObjectURL(a.file);
   const item={clip,url,video:null,image:null};items.push(item);
   if(clip.kind==='video'){
    const video=document.createElement('video');item.video=video;
    video.muted=true;video.playsInline=true;video.preload='auto';video.src=url;
    if(video.readyState<2)await mediaWait(video,'loadeddata');
    assert(Number.isFinite(video.duration)&&video.duration>0&&video.duration<=limits().sourceSeconds&&video.videoWidth>0&&video.videoHeight>0,'Local video duration/dimensions exceed limits for this device.');
    assert(clip.inPoint+clip.duration*clip.speed<=video.duration+.045,'Trim exceeds actual decoded video duration.');
    assert(withinVisual(video.videoWidth,video.videoHeight),'Video exceeds 4 megapixels / 4096px local decoder limit.');
    video.playbackRate=clip.speed;
    await seekVideo(video,clip.inPoint);
   }else{
    const im=new Image();item.image=im;im.src=url;if(!im.complete||!im.naturalWidth)await mediaWait(im,'load');
    assert(withinVisual(im.naturalWidth,im.naturalHeight),'Image exceeds 4 megapixels / 4096px local decoder limit.');
   }
  }
  return items;
 }catch(e){cleanMedia(items);throw e;}
}
function paintSource(ctx,source,w,h,look){
 const sw=source.videoWidth||source.naturalWidth||source.width,sh=source.videoHeight||source.naturalHeight||source.height;
 assert(sw>0&&sh>0,'Source frame unavailable.');
 const s=Math.max(w/sw,h/sh);ctx.save();
 try{
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  const filter=colorFilter(look);
  assert(filter==='none'||'filter' in ctx,'This browser does not support selected color look; select Neutral.');
  if('filter' in ctx)ctx.filter=filter;
  ctx.drawImage(source,(w-sw*s)/2,(h-sh*s)/2,sw*s,sh*s);
 }finally{ctx.restore();}
}
function makeSurface(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
export function createCutRenderer({canvas,assets,onStatus=()=>{},onTime=()=>{}}){
 assert(canvas instanceof HTMLCanvasElement&&assets instanceof Map,'Canvas and local asset Map are required.');
 const ctx=canvas.getContext('2d',{alpha:false});assert(ctx,'Canvas is unavailable.');
 let p=null,items=[],position=0,generation=0,closed=false,playing=false,exporting=false,raf=0,active=-1,previewClock=0,previewOffset=0;
 let audioCtx=null,previewMix=null,previewSources=[],decodedAudio=new Map(),exportAbort=null,stageA=null,stageB=null,loadQueue=Promise.resolve(),seekQueue=Promise.resolve(),seekTicket=0,playTicket=0;
 const status=text=>onStatus(String(text));
 const stopVisuals=()=>{for(const i of items)i.video?.pause();active=-1;};
 function stopNodes(nodes){for(const n of nodes){try{n.stop()}catch{}try{n.disconnect()}catch{}}}
 function pause(){
  ++playTicket;playing=false;cancelAnimationFrame(raf);raf=0;stopVisuals();stopNodes(previewSources);previewSources=[];
  try{previewMix?.disconnect()}catch{}previewMix=null;
 }
 function ensureAudioContext(){
  if(!audioCtx){const AC=globalThis.AudioContext||globalThis.webkitAudioContext;assert(AC,'This browser cannot mix local audio. No silent export is substituted.');audioCtx=new AC();}
  return audioCtx;
 }
 async function audioBuffers(project,ac){
  const wanted=new Map();let decodedBytes=0;
  const unique=new Set(project.audio.map(c=>c.assetId));
  assert(unique.size<=limits().audioAssets,'Use at most '+limits().audioAssets+' distinct audio sources.');
  let estimated=0;for(const id of unique){const a=localAsset(assets,id);assert(Number.isFinite(a.duration)&&a.duration>0&&a.duration<=limits().sourceSeconds,'Audio source duration exceeds '+limits().sourceSeconds+' seconds; trim locally first.');estimated+=a.duration;}
  assert(estimated<=limits().audioSeconds,'Total decoded audio sources exceed '+limits().audioSeconds+' seconds; use shorter local audio.');
  for(const c of project.audio){
   const a=localAsset(assets,c.assetId);
   let rec=wanted.get(c.assetId)||decodedAudio.get(c.assetId);
   if(!rec||rec.file!==a.file){
    let buffer;try{buffer=await ac.decodeAudioData(await a.file.arrayBuffer());}catch{throw Error('Selected local audio could not be decoded. Try a cleared PCM WAV.');}
    assert(buffer.duration>0&&buffer.duration<=limits().sourceSeconds&&buffer.numberOfChannels>=1&&buffer.numberOfChannels<=2&&buffer.length<=limits().sourceSeconds*buffer.sampleRate,'Local audio exceeds source duration/stereo/sample limits.');
    rec={file:a.file,buffer};
   }
   assert(c.inPoint+c.duration<=rec.buffer.duration+.005,'Audio trim exceeds actual decoded local soundtrack.');
   if(!wanted.has(c.assetId)){decodedBytes+=rec.buffer.length*rec.buffer.numberOfChannels*4;assert(decodedBytes<=limits().audioBytes,'Decoded audio exceeds local memory budget.');}
   wanted.set(c.assetId,rec);
  }
  decodedAudio=wanted;return wanted;
 }
 function beginAudio(ac,project,buffers,offset,destination,lead=.025){
  const mix=ac.createGain();
  // Conservative summed gain prevents accidental clipping from overlapping lanes.
  const gain=Math.max(1,...project.audio.flatMap(c=>[c.start,c.start+c.duration-.0001]).map(t=>project.audio.filter(c=>t>=c.start&&t<c.start+c.duration).reduce((n,c)=>n+c.volume,0)));
  mix.gain.value=.95/gain;mix.connect(destination);
  const nodes=[];const base=ac.currentTime+lead;
  for(const c of project.audio){
   const end=c.start+c.duration;if(end<=offset)continue;
   const overlap=Math.max(c.start,offset),span=end-overlap,source=ac.createBufferSource(),volume=ac.createGain();
   source.buffer=buffers.get(c.assetId).buffer;
   const envelope=t=>c.volume*Math.min(1,c.fadeIn?Math.max(0,t/c.fadeIn):1,c.fadeOut?Math.max(0,(c.duration-t)/c.fadeOut):1);
   const startTime=base+overlap-offset, elapsed=overlap-c.start;
   volume.gain.setValueAtTime(envelope(elapsed),startTime);
   const points=[c.fadeIn,c.duration-c.fadeOut,c.duration];
   if(c.fadeIn&&c.fadeOut&&c.fadeIn+c.fadeOut>c.duration)points.push(c.duration*c.fadeIn/(c.fadeIn+c.fadeOut));
   for(const t of [...new Set(points)].sort((a,b)=>a-b))if(t>elapsed)volume.gain.linearRampToValueAtTime(envelope(t),startTime+t-elapsed);
   source.connect(volume);volume.connect(mix);
   source.start(base+overlap-offset,c.inPoint+overlap-c.start,Math.min(span,source.buffer.duration-(c.inPoint+overlap-c.start)));
   source.onended=()=>{try{volume.disconnect()}catch{}};
   nodes.push(source);
  }
  return {nodes,mix,base};
 }
 function fitCanvas(quality='720'){
  const [w,h]=cutDimensions(p.aspect,quality);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;stageA=null;stageB=null;}
 }
 async function exactFrame(t){
  const cur=clipAt(p,t),item=items[cur.index];if(!item)return;
  if(item.video)await seekVideo(item.video,item.clip.inPoint+(cur.t-item.clip.start)*item.clip.speed);
  if(cur.index>0&&item.clip.transition&&item.clip.transition!=='none'&&cur.t-item.clip.start<TRANSITION){
   const prev=items[cur.index-1];if(prev.video)await seekVideo(prev.video,prev.clip.inPoint+Math.max(0,prev.clip.duration-.05)*prev.clip.speed);
  }
  paint(cur.t,cur.index);
 }
 function paint(t,index){
  const w=canvas.width,h=canvas.height,item=items[index];assert(item,'No visual clip at this time.');
  const source=item.video||item.image;ctx.fillStyle='#080713';ctx.fillRect(0,0,w,h);
  const elapsed=t-item.clip.start;
  if(index>0&&item.clip.transition&&item.clip.transition!=='none'&&elapsed>=0&&elapsed<Math.min(TRANSITION,item.clip.duration)){
   const previous=items[index-1];stageA||=makeSurface(w,h);stageB||=makeSurface(w,h);
   const a=stageA.getContext('2d',{alpha:false}),b=stageB.getContext('2d',{alpha:false});
   paintSource(a,previous.video||previous.image,w,h,previous.clip.colorLook);
   paintSource(b,source,w,h,item.clip.colorLook);
   assert(drawTransition(ctx,{previous:stageA,current:stageB},elapsed/Math.min(TRANSITION,item.clip.duration),w,h,item.clip.transition),'Transition failed.');
  }else paintSource(ctx,source,w,h,item.clip.colorLook);
  for(let n=0;n<p.layers.length;n++){
   const c=p.layers[n];if(t<c.start||t>=c.start+c.duration)continue;
   const im=items[p.visuals.length+n]?.image;assert(im?.naturalWidth,'Local image overlay missing.');
   const u=clamp((t-c.start)/c.duration,0,1),e=u*u*(3-2*u),lerp=(a,b)=>a+(b-a)*e;
   const scale=lerp(c.scale,c.endScale),ratio=Math.min(w/im.naturalWidth,h/im.naturalHeight)*scale,dw=im.naturalWidth*ratio,dh=im.naturalHeight*ratio;
   ctx.save();ctx.globalAlpha=c.opacity;ctx.drawImage(im,lerp(c.x,c.endX)*w-dw/2,lerp(c.y,c.endY)*h-dh/2,dw,dh);ctx.restore();
  }
  for(const cue of p.overlays){
   if(t<cue.start||t>=cue.start+cue.duration)continue;
   const style=cue.captionStyle|| (cue.preset==='title'?'pop':cue.preset==='lower-third'?'clean-pill':'minimal-cinema');
   const result=drawCaption(ctx,cue,t,w,h,style);
   assert(result.drawn,'A caption does not fit the canvas. Split or shorten the cue before exporting.');
  }
 }
 async function prime(offset){
  stopVisuals();
  const point=clipAt(p,offset);
  for(let n=0;n<items.length;n++){
   const item=items[n];if(!item.video)continue;
   const t=n===point.index?item.clip.inPoint+(point.t-item.clip.start)*item.clip.speed:n===point.index-1?item.clip.inPoint+Math.max(0,item.clip.duration-.05)*item.clip.speed:item.clip.inPoint;
   await seekVideo(item.video,t);
  }
  await exactFrame(offset);
 }
 function liveFrame(t,onError){
  const {index,t:time}=clipAt(p,t),item=items[index];
  if(active!==index){
   if(active>=0)items[active]?.video?.pause();
   active=index;
   if(item.video){
    const expected=item.clip.inPoint+(time-item.clip.start)*item.clip.speed;
    if(Math.abs(item.video.currentTime-expected)>.09)item.video.currentTime=expected;
    item.video.play().catch(onError);
   }
  }
  if(item.video&&item.video.readyState<2)throw Error('Video decoding stalled. Retry with a shorter local clip.');
  paint(time,index);
 }
 async function load(project){
  assert(!closed&&!exporting,'Editor is busy or closed.');
  pause();const ticket=++generation;
  assert(!Array.isArray(project?.visuals)||!project.visuals.some(c=>c.kind==='video'&&c.volume!==undefined&&c.volume!==0),'Embedded video audio is unsupported; explicitly mute and import separate audio.');
  const validated=validateProject(project,assets);
  assert(duration(validated)<=60,'Use a timeline of up to 60 seconds.');
  assert(!validated.visuals.some(c=>c.kind==='video'&&c.volume!==undefined&&c.volume!==0),'Embedded video audio is unsupported; set visual volume to zero and use the separate audio lane.');
  assert(validated.layers.length<=(mobileDevice()?3:6),'Too many local image layers for this device.');
  assert(validated.visuals.length<=limits().videos,'Use at most '+limits().videos+' visual clips on this device.');
  if(!validated.visuals.length){cleanMedia(items);items=[];p=validated;position=0;fitCanvas();ctx.fillStyle='#080713';ctx.fillRect(0,0,canvas.width,canvas.height);onTime(0);status('Add a local visual clip to begin.');return true;}
  const ids=new Set([...validated.visuals,...validated.audio,...validated.layers].map(c=>c.assetId));let bytes=0;
  for(const id of ids){const a=localAsset(assets,id);bytes+=a.file.size;if(a.kind!=='audio')assert(withinVisual(a.width,a.height),'Visual source must have verified dimensions within 4MP / 4096px before decode.');if(a.kind!=='image')assert(Number.isFinite(a.duration)&&a.duration>0&&a.duration<=limits().sourceSeconds,'Local source duration exceeds '+limits().sourceSeconds+' seconds; trim locally first.');}
  assert(bytes<=limits().total,'Local project source files exceed '+limits().total/MiB+'MiB total.');
  const prior=loadQueue;
  let release;loadQueue=new Promise(resolve=>{release=resolve;});
  await prior.catch(()=>{});
  if(ticket!==generation||closed){release();return false;}
  cleanMedia(items);items=[];p=null;
  let next;
  try{next=await prepareVisuals(validated,assets);}finally{release();}
  if(ticket!==generation||closed){cleanMedia(next);return false;}
  cleanMedia(items);items=next;p=validated;position=0;fitCanvas();await exactFrame(0);
  status(p.visuals.some(c=>c.kind==='video')?'Loaded locally. Visual video clips are muted; add separate audio tracks for sound.':'Loaded locally.');onTime(0);return true;
 }
 async function seek(t){
  assert(p&&!closed&&!exporting,'Load a local project first.');
  pause();if(!p.visuals.length){position=0;onTime(0);return 0;}const point=clamp(Number(t)||0,0,duration(p));
  const ticket=++seekTicket, version=generation, previous=seekQueue;
  let release;seekQueue=new Promise(resolve=>{release=resolve;});
  await previous.catch(()=>{});
  try{if(ticket!==seekTicket||version!==generation||closed||exporting)return position;position=point;await exactFrame(point);if(ticket===seekTicket&&version===generation)onTime(point);return point;}finally{release();}
 }
 async function play(){
  assert(p?.visuals.length&&!exporting&&!closed,'Load a local visual project first.');
  if(playing)return;const ticket=generation,token=++playTicket;
  if(position>=duration(p))position=0;
  let ac,buffers;
  if(p.audio.length){ac=ensureAudioContext();await ac.resume();buffers=await audioBuffers(p,ac);}
  await prime(position);if(ticket!==generation||token!==playTicket||closed||exporting)return;
  playing=true;previewOffset=position;
  if(ac){const started=beginAudio(ac,p,buffers,position,ac.destination);previewMix=started.mix;previewSources=started.nodes;previewClock=performance.now()+25;}
  else previewClock=performance.now();
  function tick(now){
   if(!playing||closed||exporting)return;
   try{
    position=clamp(previewOffset+Math.max(0,(now-previewClock)/1000),0,duration(p));
    liveFrame(position,e=>{pause();status(e.message);});onTime(position);
    if(position>=duration(p)){pause();return;}
    raf=requestAnimationFrame(tick);
   }catch(e){pause();status(e.message);}
  }
  raf=requestAnimationFrame(tick);
 }
 async function exportVideo({format='auto',quality='720',signal,onProgress=()=>{},allowMutedVideo=false}={}){
  assert(p?.visuals.length&&!closed&&!exporting,'Load a visual project before exporting.');
  assert(!p.visuals.some(c=>c.kind==='video')||allowMutedVideo===true,'Confirm visual video clips are muted and import any narration/music as separate audio before export.');
  assert(canvas.captureStream&&typeof MediaRecorder!=='undefined'&&typeof MediaRecorder.isTypeSupported==='function','Native browser recording unavailable.');
  assert(!document.hidden,'Keep the editor tab visible during export.');
  if(signal?.aborted)throw abortError();
  pause();exporting=true;const stopper=new AbortController();exportAbort=stopper;
  const externalAbort=()=>stopper.abort();signal?.addEventListener('abort',externalAbort,{once:true});
  let ac,buffers,mix,nodes=[],audioStream,silentClock,stream,recorder,frameTimer,watchdog,parts=[],totalBytes=0,abortReason='',stopResolve;
  const savedPos=position;
  try{
   const hasAudio=p.audio.length>0,fmt=cutRecordingFormat(format,hasAudio,x=>MediaRecorder.isTypeSupported(x));
   assert(fmt,'No supported native recording format for this project audio.');
   let cfg=profile(quality,fmt);
   if(hasAudio){ac=ensureAudioContext();await ac.resume();buffers=await audioBuffers(p,ac);}
   fitCanvas(cfg.quality);await prime(0);
   if(cfg.quality==='1080'){
    const times=[];for(let i=0;i<4;i++){
     const start=performance.now();paint(0,0);ctx.getImageData(0,0,1,1);times.push(performance.now()-start);
    }
    if(Math.max(...times)>125||times.reduce((n,x)=>n+x,0)/times.length>62){
     cfg={quality:'720',fps:24,reason:'HD canvas draw budget exceeded; 720 output.'};fitCanvas('720');await prime(0);
    }
   }
   const [w,h]=[canvas.width,canvas.height];
   if(stopper.signal.aborted)throw abortError();
   stream=canvas.captureStream(cfg.fps);
   if(hasAudio){audioStream=ac.createMediaStreamDestination();
    // Keep the destination producing silent packets while the encoder starts,
    // before any real dialogue is scheduled.
    silentClock=ac.createConstantSource();silentClock.offset.value=0;silentClock.connect(audioStream);silentClock.start();
    for(const track of audioStream.stream.getAudioTracks())stream.addTrack(track);}
   recorder=new MediaRecorder(stream,{mimeType:fmt.mime,videoBitsPerSecond:cfg.quality==='1080'?2900000:2500000,audioBitsPerSecond:128000});
   let recordError=null,finishing=false,startResolve;
   const startedRecording=new Promise(resolve=>{startResolve=resolve;});
   const done=new Promise(resolve=>{
    recorder.onstart=startResolve;
    recorder.ondataavailable=e=>{
     if(e.data?.size){totalBytes+=e.data.size;if(totalBytes>60*1024*1024){recordError=Error('Video exceeded 60MiB export guard.');stopper.abort();}else parts.push(e.data);}
    };
    recorder.onerror=()=>{recordError=Error('Browser recording failed.');stopper.abort();resolve();};
    recorder.onstop=resolve;
   });
   const seconds=duration(p);
   status('Preparing real '+fmt.label+' export. '+fmt.reason+' '+cfg.reason);
   recorder.start(250);paint(0,0);
   // Do not schedule dialogue until the recorder actually starts. A native
   // encoder can take 100+ms to initialize; scheduling earlier silently loses
   // the first syllable. A short held-frame lead lets audio begin safely.
   let startTimer,warmup;
   warmup=setInterval(()=>{if(stopper.signal.aborted)return;paint(0,0);},1000/cfg.fps);
   await Promise.race([startedRecording,done.then(()=>{if(!finishing)throw Error('Recorder stopped before start.');}),new Promise((_,reject)=>{startTimer=setTimeout(()=>reject(Error('Native recorder did not start.')),5000);})]).finally(()=>{clearTimeout(startTimer);clearInterval(warmup);});
   let start=performance.now(),audioEnd=0;
   if(hasAudio){const started=beginAudio(ac,p,buffers,0,audioStream,.075);mix=started.mix;nodes=started.nodes;start+=75;audioEnd=started.base+seconds;}
   const run=new Promise(resolve=>{
    stopResolve=resolve;
    const interval=1000/cfg.fps;
    const tick=()=>{
     if(stopper.signal.aborted||document.hidden||closed){abortReason=document.hidden?'Editor tab hidden; export stopped.':'Export cancelled.';stopper.abort();resolve();return;}
     const elapsed=clamp((performance.now()-start)/1000,0,seconds);
     try{liveFrame(elapsed,e=>{recordError=e;stopper.abort();resolve();});onProgress(elapsed/seconds);onTime(elapsed);}
     catch(e){recordError=e;stopper.abort();resolve();return;}
     if(elapsed>=seconds){
      // Drain the last audio and video packet; never cut the final dialogue.
      const remain=hasAudio?Math.max(0,(audioEnd-ac.currentTime)*1000):0;
      frameTimer=setTimeout(resolve,Math.max(interval,remain)+90);return;
     }
     const next=start+(Math.floor((performance.now()-start)/interval)+1)*interval;
     frameTimer=setTimeout(tick,Math.max(0,next-performance.now()));
    };
    frameTimer=setTimeout(tick,0);
    watchdog=setTimeout(()=>{abortReason='Export timed out.';stopper.abort();resolve();},(seconds+15)*1000);
   });
   const abortRun=()=>stopResolve?.();stopper.signal.addEventListener('abort',abortRun,{once:true});
   await Promise.race([run,done.then(()=>{if(!finishing&&!stopper.signal.aborted){recordError=Error('Recorder stopped early.');stopper.abort();}})]);
   stopper.signal.removeEventListener('abort',abortRun);
   clearTimeout(frameTimer);clearTimeout(watchdog);stopVisuals();stopNodes(nodes);nodes=[];
   finishing=true;if(recorder.state!=='inactive')recorder.stop();
   await Promise.race([done,new Promise((_,reject)=>setTimeout(()=>reject(Error('Recorder did not finalize the file.')),8000))]);
   if(recordError)throw recordError;
   if(stopper.signal.aborted){if(abortReason&&abortReason!=='Export cancelled.')throw Error(abortReason+' No partial file was offered.');throw abortError();}
   const actual=(recorder.mimeType||fmt.mime).toLowerCase();
   assert(actual.startsWith('video/'+fmt.extension),'Recorder returned a mismatched container; no file offered.');
   if(fmt.extension==='mp4'&&actual.includes('codecs='))assert(/avc1|avc3/.test(actual)&&(!hasAudio||/mp4a/.test(actual)),'Recorder returned incompatible MP4 codecs.');
   const blob=new Blob(parts,{type:actual});assert(blob.size>0,'Recorder returned no video.');
   onProgress(1);status('Recorded real '+fmt.label+' '+w+' × '+h+'. '+fmt.reason+' '+cfg.reason+' Real-time browser export timing and cadence are approximate. Review audio and playback before sharing.');
   return {blob,extension:fmt.extension,mime:actual,width:w,height:h,reason:[fmt.reason,cfg.reason].filter(Boolean).join(' '),duration:seconds,hasAudio};
  }finally{
   clearTimeout(frameTimer);clearTimeout(watchdog);signal?.removeEventListener('abort',externalAbort);
   stopVisuals();stopNodes(nodes);try{silentClock?.stop();silentClock?.disconnect()}catch{}try{mix?.disconnect()}catch{}
   try{if(recorder&&recorder.state!=='inactive')recorder.stop()}catch{}
   stream?.getTracks().forEach(t=>t.stop());audioStream?.stream.getTracks().forEach(t=>t.stop());
   parts=[];exporting=false;exportAbort=null;
   if(!closed&&p){fitCanvas('720');position=savedPos;try{await exactFrame(position)}catch{}onTime(position);}
  }
 }
 function dispose(){if(closed)return;closed=true;++generation;exportAbort?.abort();pause();cleanMedia(items);items=[];decodedAudio.clear();try{audioCtx?.close().catch(()=>{})}catch{}p=null;stageA=null;stageB=null;}
 return {load,draw:seek,seek,play,pause,exportVideo,dispose};
}
