import {validateManifest,filterCatalog,KINDS,runtime} from './catalog-core.mjs';
const $=id=>document.getElementById(id),grid=$('catalog-grid'),status=$('catalog-count'),empty=$('catalog-empty'),controls=$('catalog-controls'),search=$('catalog-search'),kind=$('catalog-kind'),availability=$('catalog-availability'),clear=$('catalog-clear');
let entries=[],active=null;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
function officialLink(label,url){const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';return a;}
function fallback(title){const box=el('div',null,'poster-fallback');box.append(el('strong',title),el('span','Poster unavailable · title text only'));return box;}
function closePlayback(){
 if(!active)return;const {video,button,stage,message,item,music}=active;active=null;music?.clear();video.pause();video.removeAttribute('src');video.replaceChildren();video.load();stage.replaceChildren();button.textContent=window.LityfiedVisualSoundtrack?.trackFor(item.id)?'Play visuals':'Play silent video';button.setAttribute('aria-pressed','false');button.setAttribute('aria-label',(window.LityfiedVisualSoundtrack?.trackFor(item.id)?'Play visuals: ':'Play silent video: ')+item.title);message.textContent='Video closed.';
}
function card(item){
 const article=el('article',null,'title-card');article.id='catalog-'+item.id;
 const cover=el('figure',null,'cover');
 if(item.poster){
  const image=el('img');image.src=item.poster;image.width=800;image.height=450;image.loading='lazy';image.decoding='async';image.alt='Reviewed poster for '+item.title;const caption=el('figcaption','Reviewed title artwork');
  image.addEventListener('error',()=>{cover.replaceChildren(fallback(item.title));},{once:true});cover.append(image,caption);
 }else cover.append(fallback(item.title));
 const meta=el('p',KINDS[item.kind]+' · '+item.year+(item.runtimeSeconds?' · '+runtime(item.runtimeSeconds):'')+(item.playback?.resolution?' · '+item.playback.resolution+' (source metadata)':''),'meta');
 const title=el('h3',item.title),description=el('p',item.description);
 const availabilityText=el('p',item.playback?(item.playback.type==='local-silent-video'?'Approved local silent video · no soundtrack':(window.LityfiedVisualSoundtrack?.trackFor(item.id)?'NASA Space Visuals · optional public-domain piano accompaniment':'Approved NASA silent visualization · streams from official media host')):'Official source page only · no in-page video');
 const rights=el('details'),summary=el('summary','Rights, credits and source');
 rights.append(summary,el('p',item.rights.status==='verified-public-domain'?'Verified public-domain basis: '+item.rights.basis:'Verified license basis: '+item.rights.basis),el('p','Reviewed: '+item.rights.reviewedAt),officialLink('Read rights source',item.rights.sourceUrl));
 const actions=el('div',null,'actions');
 article.append(cover,meta,title,description,availabilityText,el('p','Credit: '+item.rights.attribution,'title-credit'),rights,actions);
 actions.append(officialLink('Open official source page ↗',item.officialPage));
 if(item.playback){
  const button=el('button',window.LityfiedVisualSoundtrack?.trackFor(item.id)?'Play visuals':'Play silent video','action');button.type='button';button.setAttribute('aria-pressed','false');button.setAttribute('aria-label',(window.LityfiedVisualSoundtrack?.trackFor(item.id)?'Play visuals: ':'Play silent video: ')+item.title);
  const stage=el('div'),message=el('p',null,'play-status');message.setAttribute('role','status');message.setAttribute('aria-live','polite');actions.prepend(button);article.append(stage,message);
  button.addEventListener('click',()=>{
   if(active?.button===button){closePlayback();message.textContent='Video closed.';return;}
   closePlayback();
   const video=el('video');video.controls=true;video.playsInline=true;video.preload='none';video.muted=true;if(item.playback.type==='reviewed-remote-silent-video'){video.crossOrigin='anonymous';video.setAttribute('referrerpolicy','no-referrer');}video.setAttribute('aria-label','Silent video: '+item.title);
   if(item.poster)video.poster=item.poster;
   if(item.playback.captions){const track=el('track');track.kind='captions';track.src=item.playback.captions;track.srclang='en';track.label='English';video.append(track);}
   stage.append(video);let verified=false;const music=window.LityfiedVisualSoundtrack?.mount(video,stage,()=>verified);music?.select(item.id);active={video,button,stage,message,item,music};button.textContent='Close video';button.setAttribute('aria-pressed','true');button.setAttribute('aria-label','Close video: '+item.title);message.textContent='Opening approved silent video…';video.src=item.playback.src;
   video.addEventListener('loadedmetadata',()=>{if(active?.video===video&&(video.duration<600||video.videoWidth<1280||video.videoHeight<720||Math.abs(video.duration-item.runtimeSeconds)>1)){closePlayback();message.textContent='Source no longer meets the reviewed HD duration requirements.';}else if(active?.video===video){verified=true;}});
   video.addEventListener('playing',()=>{if(active?.video===video)message.textContent=window.LityfiedVisualSoundtrack?.trackFor(item.id)?'Playing Space Visuals; original NASA source is silent, optional piano soundtrack.':'Playing silent video. No soundtrack.';});
   video.addEventListener('error',()=>{if(active?.video===video){closePlayback();message.textContent='This video is unavailable. Open the official source page instead.';}});
   video.play()?.catch(()=>{if(active?.video===video)message.textContent='Use the video controls to start the silent video.';});
  });
 }
 return article;
}
function render(){
 closePlayback();const found=filterCatalog(entries,{query:search.value,kind:kind.value,availability:availability.value});
 grid.replaceChildren(...found.map(card));status.textContent=found.length===1?'1 reviewed title':found.length+' reviewed titles';
 empty.hidden=found.length!==0;
 if(!found.length)empty.textContent=entries.length?'No reviewed titles match those filters.':'No reviewed titles are available in this catalog yet. Watch Lityfied’s released originals instead.';
}
function unavailable(){closePlayback();grid.replaceChildren();controls.hidden=true;status.textContent='Catalog unavailable';empty.hidden=false;empty.textContent='The reviewed catalog is temporarily unavailable. Watch Lityfied’s released originals instead.';}
(async()=>{
 try{
  const response=await fetch('/universe/open-catalog/reviewed-catalog.json',{credentials:'omit',cache:'no-store',redirect:'error'});
  if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('Catalog unavailable');
  const text=await response.text();if(text.length>512000)throw Error('Catalog too large');
  entries=validateManifest(JSON.parse(text)).entries;
  for(const k of [...new Set(entries.map(item=>item.kind))])kind.append(new Option(KINDS[k],k));
  controls.hidden=entries.length===0;render();
 }catch{unavailable();}
})();
for(const control of [search,kind,availability])control.addEventListener('input',render);
clear.addEventListener('click',()=>{search.value='';kind.value='all';availability.value='all';render();search.focus();});
window.addEventListener('pagehide',closePlayback);
