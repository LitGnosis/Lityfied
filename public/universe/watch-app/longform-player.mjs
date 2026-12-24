import {titleFor,VIDEO,metadataMatches,durationLabel} from './longform-catalog.mjs';
export function mountPlayer(root){
 if(!root||!['/','/watch','/universe/tv.html'].includes(location.pathname))return;
 const video=root.querySelector('video'),status=root.querySelector('#lityfied-tv-status'),title=root.querySelector('#lityfied-tv-now'),retry=root.querySelector('#lityfied-tv-retry'),next=root.querySelector('#lityfied-tv-next-button'),quality=root.querySelector('#lityfied-tv-quality-readout'),direct=root.querySelector('#lityfied-tv-direct'),buttons=[...root.querySelectorAll('[data-tv-slug]')];
 if(![video,status,title,retry,next,quality,direct].every(Boolean))return;
 let selected=null,epoch=0,approved=false;
 const music=window.LityfiedVisualSoundtrack?.mount(video,video.parentElement,()=>approved);
 function clear(message){epoch++;approved=false;music?.clear();video.pause();video.removeAttribute('src');video.load();quality.textContent='Quality shown after metadata verification.';status.textContent=message;}
 function failure(msg){clear(msg);retry.hidden=!selected;}
 function choose(id){
  const item=titleFor(id);if(!item)return;
  clear('Checking reviewed HD silent source…');selected=item;music?.select(item.id);retry.hidden=true;title.textContent=item.title+' · '+durationLabel(item.duration);direct.href=item.source;video.poster=item.poster;video.crossOrigin='anonymous';video.muted=true;video.preload='metadata';
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tvSlug===id)));next.disabled=VIDEO.at(-1).id===id;
  video.src=item.src;const version=epoch;
  const timeout=setTimeout(()=>{if(epoch===version&&!approved)failure('The source did not return verified HD metadata. Try again or open the official source.');},35000);
  video.addEventListener('loadedmetadata',()=>{
   clearTimeout(timeout);if(epoch!==version||video.getAttribute('src')!==item.src)return;
   if(!metadataMatches(item,video)){failure('This rendition did not meet the reviewed 10-minute HD requirements.');return;}
   approved=true;quality.textContent=video.videoHeight+'p · Verified source metadata';status.textContent='NASA Space Visuals · no original audio. Optional public-domain piano soundtrack.';video.play()?.catch(()=>{if(epoch===version)status.textContent='Use Play to start the verified visual and its optional music.';});
  },{once:true});
 }
 video.addEventListener('play',()=>{if(!approved)video.pause();});
 video.addEventListener('error',()=>{if(video.hasAttribute('src'))failure('The reviewed source is temporarily unavailable. Retry or open the official source.');});
 buttons.forEach(b=>b.addEventListener('click',()=>choose(b.dataset.tvSlug)));
 retry.addEventListener('click',()=>selected&&choose(selected.id));next.addEventListener('click',()=>{const i=VIDEO.indexOf(selected);if(i>=0&&VIDEO[i+1])choose(VIDEO[i+1].id);});
 addEventListener('pagehide',()=>clear('Choose a verified title.'));
 const dialog=document.getElementById('watch-app-theater');dialog?.addEventListener('close',()=>clear('Choose a verified title.'));
}
if(typeof document!=='undefined')mountPlayer(document.getElementById('lityfied-tv'));
