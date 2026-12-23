'use strict';
(() => {
 const $=id=>document.getElementById(id);
 const consent=$('consent'),start=$('start'),stop=$('stop'),reset=$('reset'),status=$('status'),timer=$('timer'),preview=$('preview'),download=$('download');
 const MAX_MS=15000, MAX_BYTES=1024*1024;
 let generation=0, session=null, url=null, pending=false, busy=false;
 const supported=!!(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
 const formats=['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg;codecs=opus'];
 function controls(){start.disabled=!supported||!consent.checked||pending||busy||document.hidden;stop.disabled=!(session&&session.recording);reset.disabled=!url&&!pending&&!session;}
 function tracksOff(s){s?.stream?.getTracks().forEach(t=>t.stop());}
 function releaseUrl(){preview.pause();preview.removeAttribute('src');preview.load();preview.hidden=true;download.removeAttribute('href');download.hidden=true;if(url) URL.revokeObjectURL(url);url=null;}
 function clearSchedule(s){if(s){clearTimeout(s.deadline);clearInterval(s.clock);}}
 function clear(message='Nothing recorded yet.'){
  generation++;pending=false;busy=false;const s=session;session=null;clearSchedule(s);if(s){s.discard=true;s.chunks.length=0;try{if(s.recorder.state!=='inactive')s.recorder.stop();}catch{} tracksOff(s);}
  releaseUrl();timer.textContent='15 seconds remaining';status.textContent=message;controls();
 }
 function end(s,discard=false,message='Recording stopped. Preparing local file…'){
  if(!s||s!==session)return;
  if(discard)s.discard=true;
  s.recording=false;clearSchedule(s);
  try{if(s.recorder.state!=='inactive')s.recorder.stop();}catch{s.discard=true;}
  tracksOff(s);status.textContent=message;controls();
  if(s.discard)clear(message);
 }
 async function begin(){
  if(start.disabled)return;clear();const request=++generation;pending=true;status.textContent='Waiting for browser microphone permission…';controls();
  let stream;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
   if(request!==generation||document.hidden||!consent.checked){stream.getTracks().forEach(t=>t.stop());if(request===generation)clear('Microphone request cancelled.');return;}
   const mime=formats.find(x=>MediaRecorder.isTypeSupported?.(x));
   const recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:96000});
   const s={stream,recorder,recording:true,chunks:[],bytes:0,discard:false};session=s;pending=false;busy=true;
   recorder.addEventListener('dataavailable',e=>{
    if(s!==session||s.discard||!e.data?.size)return;
    s.bytes+=e.data.size;if(s.bytes>MAX_BYTES){end(s,true,'Recording exceeded the safe local file limit. Try again.');return;}s.chunks.push(e.data);
   });
   recorder.addEventListener('stop',()=>{
    tracksOff(s);clearSchedule(s);if(s!==session||s.discard)return;
    if(!s.bytes){clear('No audio captured. Try again.');return;}
    const type=recorder.mimeType||s.chunks[0].type||'application/octet-stream';
    const blob=new Blob(s.chunks,{type});s.chunks.length=0;
    const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':type.includes('webm')?'webm':type.includes('wav')?'wav':'audio';
    releaseUrl();url=URL.createObjectURL(blob);preview.src=url;preview.hidden=false;download.href=url;download.download='lityfied-offer.'+ext;download.hidden=false;session=null;busy=false;status.textContent='Recording ready. Listen or download the local audio.';controls();
   });
   recorder.addEventListener('error',()=>{if(s===session)end(s,true,'Recording failed. No audio retained.');});
   stream.getAudioTracks().forEach(t=>t.addEventListener('ended',()=>{if(s===session&&s.recording)end(s,false,'Microphone closed. Preparing local file…');}));
   recorder.start(200);s.started=performance.now();status.textContent='Recording locally. Stops automatically after 15 seconds.';
   s.clock=setInterval(()=>{if(s.recording)timer.textContent=Math.max(0,Math.ceil((MAX_MS-(performance.now()-s.started))/1000))+' seconds remaining';},100);
   s.deadline=setTimeout(()=>{timer.textContent='0 seconds remaining';end(s,false,'15-second limit reached. Preparing local file…');},MAX_MS);
   controls();
  }catch(e){tracksOff({stream});if(request!==generation)return;clear(e?.name==='NotAllowedError'?'Microphone permission denied or blocked. No audio recorded.':e?.name==='NotFoundError'?'No microphone found.':'Unable to record audio in this browser. No audio retained.');}
 }
 consent.addEventListener('change',()=>{if(!consent.checked&&(pending||session||url))clear('Consent withdrawn. Recording cleared.');controls();});
 start.addEventListener('click',begin);stop.addEventListener('click',()=>end(session));reset.addEventListener('click',()=>clear('Recording cleared.'));
 document.addEventListener('visibilitychange',()=>{if(document.hidden){if(pending)clear('Microphone request cancelled because the page was hidden.');else if(session?.recording)end(session,false,'Page hidden. Microphone stopped.');}controls();});
 window.addEventListener('pagehide',()=>clear('Microphone closed and local recording cleared.'));
 if(!supported)status.textContent='Microphone recording is not supported here. Try a modern browser on HTTPS.';
 controls();
})();
