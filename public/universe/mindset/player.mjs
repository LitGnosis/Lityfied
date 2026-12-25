import {getInterview,matchesExpectedMedia} from './catalog.mjs';
const routePaths=new Set(['/watch/mindset','/universe/mindset.html']);
if(routePaths.has(location.pathname)){
 const stage=document.querySelector('#mindset-player'),media=document.querySelector('#mindset-media'),title=document.querySelector('#mindset-title'),status=document.querySelector('#mindset-status'),source=document.querySelector('#mindset-source'),captionStatus=document.querySelector('#mindset-caption-status'),stop=document.querySelector('#mindset-stop');
 if(stage&&media&&title&&status&&source&&captionStatus&&stop){
  let active=null,lastTrigger=null;
  function release(){
   if(!active)return;
   const {video,timer}=active;active=null;clearTimeout(timer);
   video.pause();video.removeAttribute('src');video.replaceChildren();video.load();media.replaceChildren();
  }
  function begin(id,button){
   const item=getInterview(id);if(!item)return;
   release();lastTrigger=button;
   stage.hidden=false;title.textContent=item.title;source.href=item.source;
   status.textContent='Connecting to the original publisher…';captionStatus.textContent=item.audioLanguage==='Dutch'?'Original Dutch speech; English publisher subtitles are available through CC. Translation may contain errors.':item.audioLanguage==='English'?'Original English speech; English automatic source captions are available through CC. Transcription may contain errors.':'Original publisher speech; English source captions or subtitles are available through CC. Source transcription or translation may contain errors.';
   const video=document.createElement('video');
   video.controls=true;video.playsInline=true;video.preload='none';video.crossOrigin='anonymous';video.poster=item.poster;
   video.setAttribute('aria-label',item.title);
   const track=document.createElement('track');track.kind=item.captionKind;track.srclang='en';track.label=item.captionLabel;track.src=item.caption;track.default=true;
   video.append(track);media.append(video);
   const session={video,timer:0,checked:false,advanced:false,button};
   active=session;
   const stillActive=()=>active===session;
   function fail(text){
    if(!stillActive())return;
    release();status.textContent=text+' Open the verified publisher source below to continue.';
   }
   session.timer=setTimeout(()=>{if(!session.advanced)fail('Playback could not be established.');},30000);
   track.addEventListener('error',()=>{if(stillActive())captionStatus.textContent='Local captions could not load. The publisher source has its original transcript.';});
   video.addEventListener('loadedmetadata',()=>{
    if(!stillActive())return;
    if(!matchesExpectedMedia(item,{duration:video.duration,width:video.videoWidth,height:video.videoHeight})){
     fail('This source no longer matches its reviewed HD runtime.');return;
    }
    session.checked=true;status.textContent='Starting the reviewed HD interview…';
   });
   video.addEventListener('timeupdate',()=>{
    if(!stillActive()||!session.checked||video.currentTime<=.2||video.paused)return;
    if(!session.advanced){session.advanced=true;clearTimeout(session.timer);}
    if(status.textContent!=='Playing from The Mind of the Universe · VPRO')status.textContent='Playing from The Mind of the Universe · VPRO';
   });
   video.addEventListener('waiting',()=>{if(stillActive())status.textContent='Buffering from the publisher…';});
   video.addEventListener('pause',()=>{if(stillActive()&&session.advanced&&!video.ended)status.textContent='Paused';});
   video.addEventListener('ended',()=>{if(stillActive())status.textContent='Interview complete';});
   video.addEventListener('error',()=>fail('This HD video could not load.'));
   video.src=item.src;
   // The only remote request is initiated in direct response to the viewer's Play action.
   try{video.play().catch(()=>{if(stillActive())status.textContent='Press Play in the native player to continue.';});}catch{fail('This browser could not start playback.');}
   stage.focus({preventScroll:true});stage.scrollIntoView({block:'start'});
  }
  for(const button of document.querySelectorAll('button[data-interview]')){
   if(!getInterview(button.dataset.interview))continue;
   button.hidden=false;button.addEventListener('click',()=>begin(button.dataset.interview,button));
  }
  stop.addEventListener('click',()=>{
   const previous=lastTrigger;lastTrigger=null;release();stage.hidden=true;source.removeAttribute('href');title.textContent='';status.textContent='';captionStatus.textContent='';
   previous?.focus();
  });
  window.addEventListener('pagehide',release);
 }
}
