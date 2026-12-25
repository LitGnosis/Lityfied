import {titleFor,VIDEO,metadataMatches,durationLabel,sourceOrder} from './longform-catalog.mjs';
export function mountPlayer(root){
 if(!root||!['/','/watch','/universe/tv.html'].includes(location.pathname))return;
 const video=root.querySelector('video'),status=root.querySelector('#lityfied-tv-status'),title=root.querySelector('#lityfied-tv-now'),retry=root.querySelector('#lityfied-tv-retry'),next=root.querySelector('#lityfied-tv-next-button'),quality=root.querySelector('#lityfied-tv-quality-readout'),direct=root.querySelector('#lityfied-tv-direct'),buttons=[...root.querySelectorAll('[data-tv-slug]')];
 if(![video,status,title,retry,next,quality,direct].every(Boolean))return;
 let selected=null,epoch=0,approved=false,attempt=0,source=null,timer=null;video.controls=false;
 const music=window.LityfiedVisualSoundtrack?.mount(video,video.parentElement,()=>approved);
 function clear(message){epoch++;approved=false;source=null;clearTimeout(timer);video.controls=false;music?.clear();video.pause();video.removeAttribute('src');video.load();quality.textContent='Quality shown after metadata verification.';status.textContent=message;}
 function failure(msg){clear(msg);retry.hidden=!selected;}
 function fallback(msg){if(selected&&attempt+1<sourceOrder(selected,video,navigator).length){choose(selected.id,attempt+1);return;}failure(msg+' Retry or open the official source.');}
 function choose(id,number=0){
  const item=titleFor(id);if(!item)return;
  clear(number?'Trying alternate video format…':'Checking reviewed HD silent source…');selected=item;attempt=number;music?.select(item.id);retry.hidden=true;title.textContent=item.title+' · '+durationLabel(item.duration);direct.href=item.source;video.poster=item.poster;video.crossOrigin='anonymous';video.muted=true;video.preload='metadata';
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tvSlug===id)));next.disabled=VIDEO.at(-1).id===id;
  source=sourceOrder(item,video,navigator)[attempt];
  if(!source){failure('No supported video format in this browser. Open the official source.');return;}
  const version=epoch;video.src=source;
  timer=setTimeout(()=>{if(epoch===version&&!approved)fallback('The source did not return verified HD metadata.');},25000);
  // Start on the actual title button gesture; do not wait until the
  // browser's transient user activation has already expired on iOS.
  Promise.resolve(video.play()).catch(err=>{if(epoch===version&&err.name!=='AbortError'&&err.name!=='NotAllowedError')fallback('The reviewed source could not start.');});
 }
 video.addEventListener('loadedmetadata',()=>{
   if(!selected||!source||video.getAttribute('src')!==source)return;
   clearTimeout(timer);if(!metadataMatches(selected,video)){fallback('This rendition did not meet the reviewed 10-minute HD requirements.');return;}
   approved=true;video.controls=true;quality.textContent=video.videoHeight+'p · Verified source metadata';status.textContent=video.paused?'Use Play to start the verified visual and its optional music.':'NASA Space Visuals · no original audio. Optional public-domain piano soundtrack.';
 });
 video.addEventListener('error',()=>{if(source&&video.getAttribute('src')===source)fallback('The reviewed source is temporarily unavailable.');});
 buttons.forEach(b=>b.addEventListener('click',()=>choose(b.dataset.tvSlug)));
 retry.addEventListener('click',()=>selected&&choose(selected.id));next.addEventListener('click',()=>{const i=VIDEO.indexOf(selected);if(i>=0&&VIDEO[i+1])choose(VIDEO[i+1].id);});
 addEventListener('pagehide',()=>clear('Choose a verified title.'));
 const dialog=document.getElementById('watch-app-theater');dialog?.addEventListener('close',()=>clear('Choose a verified title.'));
}
if(typeof document!=='undefined')mountPlayer(document.getElementById('lityfied-tv'));
