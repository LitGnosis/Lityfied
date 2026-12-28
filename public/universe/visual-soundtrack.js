/* Local, opt-out piano accompaniments rendered from historic public-domain scores.
   Original NASA footage stays untouched. No music/media loads before a viewer plays. */
(function(){
 'use strict';
 const tracks=Object.freeze({
  'cosmic-cycles-sun':Object.freeze({title:'Claude Debussy — Première Arabesque',edition:'Durand et Fils, 1904',src:'/universe/space-visuals/sun.mp3',score:'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1777'}),
  'cosmic-cycles-moon':Object.freeze({title:'Claude Debussy — Clair de Lune',edition:'E. Fromont, 1905',src:'/universe/space-visuals/moon.mp3',score:'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1778'}),
  'cosmic-cycles-big-bang':Object.freeze({title:'Franz Schubert — Impromptu in C minor, D. 899 No. 1',edition:'Breitkopf & Härtel, 1888',src:'/universe/space-visuals/big-bang.mp3',score:'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1192'})
 });
 const trackFor=id=>Object.hasOwn(tracks,id)?tracks[id]:null;
 function mount(video,host,ready=()=>true){
  if(!video||!host)return null;
  const doc=host.ownerDocument,box=doc.createElement('div'),button=doc.createElement('button'),credit=doc.createElement('p'),label=doc.createElement('label'),volume=doc.createElement('input'),audio=doc.createElement('audio');
  box.className='visual-soundtrack';box.hidden=true;button.type='button';button.textContent='Turn off music';button.dataset.remote='';button.setAttribute('aria-pressed','true');
  volume.type='range';volume.min='0';volume.max='1';volume.step='0.05';volume.value='0.6';label.append(' Soundtrack volume ',volume);credit.setAttribute('role','status');audio.preload='none';audio.loop=true;audio.volume=.6;audio.hidden=true;box.append(button,label,credit,audio);host.append(box);
  let item=null,enabled=true,serial=0,buffering=false,attempting=false,blocked=false;
  function labelState(message){button.textContent=blocked?'Retry sound':enabled?'Turn off music':'Play music';button.setAttribute('aria-pressed',String(enabled&&!blocked));credit.replaceChildren();
   if(!item)return;credit.append(doc.createTextNode(item.title+' · '+item.edition+' · Lityfied digital piano rendering · public-domain score. '));
   const a=doc.createElement('a');a.href=item.score;a.textContent='Score and rights';a.target='_blank';a.rel='noopener noreferrer';credit.append(a);if(message)credit.append(doc.createTextNode(' · '+message));}
  function clear(){serial++;attempting=false;audio.pause();audio.removeAttribute('src');audio.load();item=null;box.hidden=true;buffering=false;blocked=false;}
  function select(id){clear();item=trackFor(id);if(!item)return;enabled=true;box.hidden=false;labelState('This public-domain accompaniment plays by default and repeats as needed.');}
  function sync(force=false){if(!item||!Number.isFinite(audio.duration)||audio.duration<=0)return;const target=video.currentTime%audio.duration;if(force||Math.abs(audio.currentTime-target)>.7){try{audio.currentTime=target;}catch{}}audio.playbackRate=video.playbackRate;}
  function resume(force=false){
   if(item&&blocked){video.pause();return;}
   if(!item||!enabled||buffering||video.paused||video.ended||video.seeking||video.readyState<2||!ready()||attempting)return;
   if(audio.getAttribute('src')!==item.src){audio.src=item.src;}
   sync(force);if(!audio.paused)return;
   const version=serial;attempting=true;
   Promise.resolve(audio.play()).then(()=>{if(version!==serial)return;if(!enabled||buffering||video.paused||video.ended||video.seeking||!ready())audio.pause();else labelState('Music enabled');}).catch(()=>{if(version===serial)failSound();}).finally(()=>{if(version===serial)attempting=false;});
  }
  const pause=()=>audio.pause();
  function failSound(){if(!item||!enabled)return;blocked=true;pause();labelState('Playback paused because the soundtrack could not start. Retry sound or choose another program.');video.pause();}
  button.addEventListener('click',()=>{if(blocked){blocked=false;enabled=true;serial++;attempting=false;audio.load();if(audio.getAttribute('src')!==item.src)audio.src=item.src;const version=serial;labelState('Starting music…');Promise.resolve(audio.play()).catch(()=>{if(version===serial)failSound();});Promise.resolve(video.play()).catch(()=>{if(version===serial)failSound();});return;}enabled=!enabled;labelState(enabled?'Music enabled':'Music off');if(enabled)resume(true);else{serial++;attempting=false;pause();}});
  volume.addEventListener('input',()=>{audio.volume=Number(volume.value);});
  audio.addEventListener('loadedmetadata',()=>sync(true));audio.addEventListener('error',failSound);
  video.addEventListener('playing',()=>{buffering=false;resume(true);});
  video.addEventListener('waiting',()=>{buffering=true;pause();});
  video.addEventListener('stalled',()=>{if(video.readyState<3){buffering=true;pause();}});
  for(const e of ['pause','ended','seeking','emptied','error'])video.addEventListener(e,pause);
  video.addEventListener('seeked',()=>{buffering=false;sync(true);resume();});
  video.addEventListener('ratechange',()=>sync(true));video.addEventListener('timeupdate',()=>{if(!video.paused&&enabled&&!buffering)sync();});
  return {select,clear};
 }
 window.LityfiedVisualSoundtrack=Object.freeze({mount,trackFor});
})();
