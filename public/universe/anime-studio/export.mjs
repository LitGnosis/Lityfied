// Native, realtime, device-local film export. No remote media, hosted models,
// speech synthesis capture, music generator, or claims of universal MP4 support.
export const MAX_EXPORT_SECONDS=60;
export const MAX_AUDIO_BYTES=25*1024*1024;
const FPS=24,MAX_OUTPUT_BYTES=64*1024*1024;
const abortError=()=>new DOMException('Export cancelled.','AbortError');
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const require=(ok,message)=>{if(!ok)throw new Error(message)};
export function exportTimeline(project){
 require(Array.isArray(project?.scenes)&&project.scenes.length>0&&project.scenes.length<=60,'Choose at least one scene; this exporter supports up to 60 seconds.');
 let total=0;
 const starts=project.scenes.map(scene=>{
  const seconds=scene?.duration;
  require(typeof seconds==='number'&&Number.isFinite(seconds)&&seconds>=1&&seconds<=30,'Each scene needs a duration from 1 to 30 seconds.');
  const start=total;total+=Math.round(seconds*1000);return {scene,start:start/1000};
 });
 require(total<=MAX_EXPORT_SECONDS*1000,'Native export is limited to 60 seconds. Split longer projects into shorter parts.');
 return {duration:total/1000,starts};
}
function checkSignal(signal){if(signal?.aborted)throw abortError()}
function withDeadline(promise,signal,ms,message){
 return new Promise((resolve,reject)=>{
  let done=false,timer;
  const finish=(error,value)=>{
   if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
   if(error)reject(error);else resolve(value);
  };
  const abort=()=>finish(abortError());
  if(signal?.aborted){finish(abortError());return}
  signal?.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>finish(new Error(message)),ms);
  Promise.resolve(promise).then(v=>finish(null,v),e=>finish(e));
 });
}
async function audioMetadata(file,duration,signal){
 const url=URL.createObjectURL(file),probe=document.createElement('audio');
 try{
  const metadata=new Promise((resolve,reject)=>{
   probe.addEventListener('loadedmetadata',()=>resolve(probe.duration),{once:true});
   probe.addEventListener('error',()=>reject(new Error('This local audio file could not be read by your browser.')),{once:true});
  });
  probe.preload='metadata';probe.src=url;
  const seconds=await withDeadline(metadata,signal,8000,'Audio metadata could not be read in time.');
  require(Number.isFinite(seconds)&&seconds>0,'The audio duration could not be verified.');
  require(seconds<=duration+.05,'Local narration is longer than the project. Shorten the narration or extend the project; speech is never automatically cut.');
 }finally{probe.removeAttribute('src');probe.load();URL.revokeObjectURL(url)}
}
// Noise-based transition effects only. No pitched oscillator, tune, rhythm,
// melody or synthetic speech. Generated solely after the user's SFX opt-in.
function noiseBuffer(ctx,seconds,seed){
 const n=Math.ceil(ctx.sampleRate*seconds),b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);
 let x=(seed|0)||12345;
 for(let i=0;i<n;i++){x^=x<<13;x^=x>>>17;x^=x<<5;d[i]=((x>>>0)/4294967295)*2-1;}
 return b;
}
function scheduleEffect(ctx,destination,when,remaining,type,seed){
 const seconds=Math.min(type==='impact' ? .145 : .24,remaining);
 if(seconds<=.015)return;
 const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
 source.buffer=noiseBuffer(ctx,seconds,seed);
 filter.type=type==='impact'?'lowpass':'bandpass';filter.Q.value=type==='impact' ? .55 : .45;
 filter.frequency.setValueAtTime(type==='impact' ? 150 : 420,when);
 if(type!=='impact'){
  filter.frequency.exponentialRampToValueAtTime(1900,when+seconds*.55);
  filter.frequency.exponentialRampToValueAtTime(300,when+seconds);
 }
 gain.gain.setValueAtTime(.0001,when);
 gain.gain.linearRampToValueAtTime(type==='impact' ? .22 : .14,when+Math.min(.012,seconds*.15));
 gain.gain.exponentialRampToValueAtTime(.0001,when+seconds);
 source.connect(filter).connect(gain).connect(destination);
 source.start(when);source.stop(when+seconds);
}
function makeAudio(ctx,decoded,effects,timeline){
 const destination=ctx.createMediaStreamDestination(),limiter=ctx.createDynamicsCompressor();
 limiter.threshold.value=-4;limiter.knee.value=6;limiter.ratio.value=8;limiter.attack.value=.003;limiter.release.value=.13;
 limiter.connect(destination);
 let narration=null;
 if(decoded){narration=ctx.createBufferSource();narration.buffer=decoded;const gain=ctx.createGain();gain.gain.value=effects ? .82 : 1;narration.connect(gain).connect(limiter);}
 return {destination,start(when){
  if(narration)narration.start(when);
  if(effects)for(const [i,entry] of timeline.starts.entries()){
   const offset=entry.start+.035;
   scheduleEffect(ctx,limiter,when+offset,timeline.duration-offset,i===0?'impact':'whoosh',0x4c49+i*73);
  }
 }};
}
function recorderFor(stream,w,h,audio){
 const candidates=audio?
 ['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4']:
 ['video/mp4;codecs=avc1.42E01E','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm','video/mp4'];
 const bitrate=clamp(Math.round(w*h*FPS*.16),800000,6000000);
 for(const mimeType of candidates){
  if(typeof MediaRecorder.isTypeSupported==='function'&&!MediaRecorder.isTypeSupported(mimeType))continue;
  try{return new MediaRecorder(stream,{mimeType,videoBitsPerSecond:bitrate,...(audio?{audioBitsPerSecond:128000}:{})})}catch{}
 }
 throw new Error('This browser cannot record MP4 or WebM with the requested audio. Try a compatible browser.');
}
async function verifiedBlob(chunks,recorder){
 const reported=chunks.find(c=>c.size&&c.type)?.type||recorder.mimeType||'';
 const base=reported.split(';')[0].toLowerCase();
 require(base==='video/webm'||base==='video/mp4','The recorder did not identify a supported video container.');
 const blob=new Blob(chunks,{type:reported});
 require(blob.size>16&&blob.size<=MAX_OUTPUT_BYTES,'The video recorder returned an empty or oversized file.');
 const b=new Uint8Array(await blob.slice(0,12).arrayBuffer());
 const signature=b[0]===0x1a&&b[1]===0x45&&b[2]===0xdf&&b[3]===0xa3?'video/webm':b[4]===0x66&&b[5]===0x74&&b[6]===0x79&&b[7]===0x70?'video/mp4':'';
 require(signature===base,'The recorded container did not match its reported MIME type. No misleading export was created.');
 return blob;
}
const report=(callback,value)=>{try{callback?.(clamp(value,0,1))}catch{}};
/**
 * Capture the current approved canvas timeline in real time.
 * onProgress receives a fraction 0..1. Return duration is planned logical
 * seconds, not a claim of exact container timestamp or broadcast mastering.
 * Caller creates/revokes the Blob download URL. No preview speech is captured.
 */
export async function recordProject({canvas,project,drawAt,audioFile=null,enableEffects=false,silentConfirmed=false,onProgress,signal}={}){
 checkSignal(signal);
 const timeline=exportTimeline(project),duration=timeline.duration;
 require(typeof drawAt==='function','A synchronous scene renderer is required.');
 require(canvas&&typeof canvas.captureStream==='function'&&typeof MediaRecorder==='function'&&typeof MediaStream==='function','Native canvas recording is not available on this browser.');
 const w=canvas.width,h=canvas.height;
 require(Number.isInteger(w)&&Number.isInteger(h)&&w>=64&&h>=64&&w%2===0&&h%2===0&&w<=1920&&h<=1920&&w*h<=1920*1080,'Choose an even canvas size no larger than 1080p.');
 require(typeof document==='undefined'||document.visibilityState==='visible','Keep the studio tab visible while recording.');
 const effects=enableEffects===true,hasNarration=audioFile!==null&&audioFile!==undefined;
 require(hasNarration||effects||silentConfirmed===true,'Choose local narration, transition sound effects, or explicitly confirm silent export.');
 if(hasNarration){
  require(audioFile instanceof Blob&&audioFile.size>0&&audioFile.size<=MAX_AUDIO_BYTES,'Choose a local audio file up to 25 MB.');
  require(!audioFile.type||audioFile.type.startsWith('audio/'),'Select an audio file for local narration.');
 }
 let audioCtx=null,audioStream=null,videoStream=null,mixed=null,recorder=null;
 try{
  let mix=null;
  if(hasNarration||effects){
   const Context=window.AudioContext||window.webkitAudioContext;
   require(Context,'Web Audio recording is unavailable on this browser.');
   audioCtx=new Context();
   // Resume under the initiating user gesture; never capture SpeechSynthesis.
   await withDeadline(audioCtx.resume(),signal,5000,'Audio export requires a deliberate click in a compatible browser.');
   require(audioCtx.state==='running','Audio export is not allowed by this browser.');
   let decoded=null;
   if(hasNarration){
    await audioMetadata(audioFile,duration,signal);
    const bytes=await withDeadline(audioFile.arrayBuffer(),signal,8000,'Local audio file could not be read.');
    decoded=await withDeadline(audioCtx.decodeAudioData(bytes),signal,10000,'Local audio could not be decoded in time.');
    require(decoded.numberOfChannels>=1&&decoded.numberOfChannels<=2&&decoded.duration>0&&decoded.duration<=duration+1/decoded.sampleRate,'Use mono or stereo narration no longer than the project.');
   }
   mix=makeAudio(audioCtx,decoded,effects,timeline);audioStream=mix.destination.stream;
  }
  checkSignal(signal);
  const initial=drawAt(0);require(!(initial&&typeof initial.then==='function'),'Scene renderer must be synchronous.');
  // Explicit frame requests avoid two competing 24fps throttles on browsers
  // that implement CanvasCaptureMediaStreamTrack.requestFrame. Otherwise let
  // the native capture cadence sample each animation-frame render.
  let manual=false,videoTrack=null;
  try{videoStream=canvas.captureStream(0);videoTrack=videoStream.getVideoTracks()[0];manual=typeof videoTrack?.requestFrame==='function'}catch{}
  if(!manual){
   for(const track of videoStream?.getTracks()||[])track.stop();
   videoStream=canvas.captureStream(FPS);videoTrack=videoStream.getVideoTracks()[0];
  }
  require(videoStream.getVideoTracks().length===1,'Canvas video track could not be started.');
  const audioTracks=audioStream?.getAudioTracks()||[];
  require(!mix||audioTracks.length===1,'An audio stream could not be recorded; no silent fallback was used.');
  mixed=new MediaStream([...videoStream.getVideoTracks(),...audioTracks]);
  recorder=recorderFor(mixed,w,h,Boolean(mix));
  const blob=await new Promise((resolve,reject)=>{
   let raf=0,watchdog=0,stopDeadline=0,finishing=false,finished=false,error=null,size=0,lastFrame=-1,start=0;
   const chunks=[];
   const cleanup=()=>{cancelAnimationFrame(raf);clearTimeout(watchdog);clearTimeout(stopDeadline);signal?.removeEventListener('abort',onAbort);document.removeEventListener('visibilitychange',visibility)};
   function done(failure,result){
    if(finished)return;finished=true;cleanup();
    if(failure)reject(failure);else resolve(result);
   }
   function stop(failure=null){
    if(finishing)return;finishing=true;error=failure;cancelAnimationFrame(raf);clearTimeout(watchdog);
    if(recorder.state==='inactive'){done(error||new Error('Recorder stopped before a complete film was assembled.'));return}
    try{recorder.stop()}catch(e){done(error||e);return}
    stopDeadline=setTimeout(()=>done(error||new Error('Recorder could not finish the video.')),5000);
   }
   function onAbort(){stop(abortError())}
   function visibility(){if(document.visibilityState!=='visible')stop(new Error('Export stopped because the studio tab was hidden. Keep it visible and try again.'))}
   function frame(now){
    if(finishing)return;
    try{
     checkSignal(signal);
     const elapsed=Math.max(0,(now-start)/1000),tick=Math.floor(elapsed*FPS);
     if(elapsed>=duration){stop();return}
     if(!manual||tick!==lastFrame){
      const result=drawAt(Math.min(duration-.001,elapsed));require(!(result&&typeof result.then==='function'),'Scene renderer must be synchronous.');lastFrame=tick;
      if(manual)videoTrack.requestFrame();
     }
     report(onProgress,Math.min(.99,elapsed/duration));
     if(!finishing)raf=requestAnimationFrame(frame);
    }catch(e){stop(e)}
   }
   recorder.addEventListener('dataavailable',e=>{
    if(!e.data?.size||finished)return;
    size+=e.data.size;
    if(size>MAX_OUTPUT_BYTES){error=new Error('Export exceeded the 64 MB device limit. Choose a shorter or smaller canvas.');stop(error);return}
    chunks.push(e.data);
   });
   recorder.addEventListener('error',()=>{error=new Error('Native video recording failed on this browser.');stop(error)});
   recorder.addEventListener('stop',async()=>{
    if(!finishing){done(new Error('Recorder ended unexpectedly before the planned film finished.'));return}
    if(error){done(error);return}
    try{checkSignal(signal);const result=await verifiedBlob(chunks,recorder);checkSignal(signal);done(null,result)}catch(e){done(e)}
   });
   signal?.addEventListener('abort',onAbort,{once:true});document.addEventListener('visibilitychange',visibility);
   try{
    checkSignal(signal);report(onProgress,0);checkSignal(signal);if(finishing||finished)return;recorder.start(250);
    const lead=mix?.destination?35:0;start=performance.now()+lead;
    if(manual){videoTrack.requestFrame();lastFrame=0;}
    if(mix)mix.start(audioCtx.currentTime+lead/1000);
    watchdog=setTimeout(()=>stop(new Error('Recording did not finish in bounded time.')),Math.ceil(duration*1000)+5000);
    raf=requestAnimationFrame(frame);
   }catch(e){stop(e)}
  });
  report(onProgress,1);
  return {blob,mime:blob.type,duration};
 }finally{
  if(recorder&&recorder.state!=='inactive')try{recorder.stop()}catch{}
  const tracks=new Set([...(mixed?.getTracks()||[]),...(videoStream?.getTracks()||[]),...(audioStream?.getTracks()||[])]);
  for(const track of tracks)try{track.stop()}catch{}
  if(audioCtx&&audioCtx.state!=='closed')await audioCtx.close().catch(()=>{});
 }
}
