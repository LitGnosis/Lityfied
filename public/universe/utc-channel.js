/* A UTC-aligned virtual channel from approved, already-public TV originals.
 * Local clock only. No ingest, analytics, credentials, or persistent storage. */
(function () {
  'use strict';
  const PROGRAMS = Object.freeze([
    Object.freeze({title:'The Borrowed Door',ms:34000,src:'/universe/the-borrowed-door.mp4',poster:'/universe/studio-front/hero-studio.webp',en:'/universe/the-borrowed-door-en.vtt',es:'/universe/the-borrowed-door-es.vtt'}),
    Object.freeze({title:'Lityfied Studio Ident',ms:19008,src:'/universe/lityfied-studio-ident.mp4',poster:'/universe/studio-front/ident.webp',en:'/universe/lityfied-studio-ident-en.vtt',es:'/universe/lityfied-studio-ident-es.vtt'}),
    Object.freeze({title:'Vespera and the Seventh Window',ms:60000,src:'/universe/friday-lore/vespera-and-the-seventh-window/short.mp4',poster:'/universe/friday-lore/vespera-and-the-seventh-window/poster.jpg',en:'/universe/friday-lore/vespera-and-the-seventh-window/en.vtt',es:'/universe/friday-lore/vespera-and-the-seventh-window/es.vtt'})
  ]);
  // Fixed epoch rather than local midnight: no daily reset or timezone shift.
  const EPOCH = Date.UTC(2026, 11, 19);
  const CYCLE = PROGRAMS.reduce((sum,p)=>sum+p.ms,0);
  function schedule(ms) {
    if(!Number.isFinite(ms)) throw new TypeError('An epoch timestamp is required');
    const cycleTime=((ms-EPOCH)%CYCLE+CYCLE)%CYCLE;
    let from=0;
    for(let index=0;index<PROGRAMS.length;index++){
      const p=PROGRAMS[index],end=from+p.ms;
      if(cycleTime<end) return Object.freeze({index,elapsedMs:cycleTime-from,nextIndex:(index+1)%PROGRAMS.length,nextAt:ms+(end-cycleTime)});
      from=end;
    }
    throw new RangeError('Invalid schedule position');
  }
  if(typeof module==='object'&&module.exports) {
    module.exports={PROGRAMS,EPOCH,CYCLE,schedule};
    return;
  }
  const root=document.getElementById('utc-channel');
  if(!root)return;
  const video=root.querySelector('video'), button=root.querySelector('#utc-channel-toggle'), list=root.querySelector('#utc-channel-lineup'),
    status=root.querySelector('#utc-channel-status'), note=root.querySelector('#utc-channel-next'), clock=root.querySelector('#utc-channel-clock');
  if(!video||!button||!list||!status||!note||!clock)return;
  const timeUtc=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  let active=false,index=-1,token=0,loading=false,finished=false,stalled=false,captionLang=null,lastSecond=-1;
  const now=()=>Date.now();
  function tell(message){status.textContent=message;}
  function setActive(value){
    active=value;
    button.textContent=value?'Leave UTC channel':'Join UTC channel';
    button.setAttribute('aria-pressed',String(value));
  }
  function leave(message){
    token++;
    setActive(false);
    loading=false;finished=false;stalled=false;
    captionPreference();
    video.pause();
    video.removeAttribute('src');
    for(const track of video.querySelectorAll('track'))track.remove();
    video.load();
    tell(message||'Channel stopped. Join again to catch the current moment.');
  }
  function captionPreference(){
    if(video.textTracks.length){
      captionLang=Array.from(video.textTracks).find(track=>track.mode==='showing')?.language||null;
    }
  }
  function setTracks(p){
    for(const track of video.querySelectorAll('track'))track.remove();
    for(const [lang,name] of [['en','English'],['es','Español']]){
      const track=document.createElement('track');
      track.kind='captions';track.srclang=lang;track.label=name;track.src=p[lang];
      video.append(track);
      track.track.mode=captionLang===lang?'showing':'disabled';
    }
  }
  function seek(position){
    const max=Number.isFinite(video.duration)?Math.max(0,video.duration-.05):Infinity;
    try{video.currentTime=Math.min(position,max);}catch{ /* Refresh after loadedmetadata. */ }
  }
  function tryPlay(){
    const version=token;
    Promise.resolve(video.play()).catch(error=>{
      if(active&&version===token&&error.name!=='AbortError'){
        leave('Playback could not start. Join again, or use the on-demand lineup below.');
      }
    });
  }
  function tune(at){
    if(!active)return;
    const p=PROGRAMS[at.index];
    captionPreference();
    loading=true;finished=false;stalled=false;index=at.index;token++;
    video.poster=p.poster;
    video.src=p.src;
    setTracks(p);
    seek(at.elapsedMs/1000);
    tell('Playing the UTC channel: '+p.title+'.');
    tryPlay();
  }
  function tick(){
    const ts=now(),at=schedule(ts);
    if(Math.floor(ts/1000)!==lastSecond){
      clock.textContent=timeUtc.format(ts)+' UTC';
      note.textContent='Now: '+PROGRAMS[at.index].title+' · Next: '+PROGRAMS[at.nextIndex].title+' at '+timeUtc.format(at.nextAt)+' UTC';
      lastSecond=Math.floor(ts/1000);
    }
    if(!active||document.hidden)return;
    if(index!==at.index){tune(at);return;}
    if(!loading&&!finished&&!stalled&&video.readyState>=2&&!video.seeking&&Math.abs(video.currentTime-at.elapsedMs/1000)>1.35) seek(at.elapsedMs/1000);
  }
  button.hidden=false;
  button.addEventListener('click',()=>{
    if(active){leave();return;}
    setActive(true);
    tune(schedule(now())); // Preserve the browser's user activation.
  });
  video.addEventListener('loadedmetadata',()=>{
    if(!active||video.currentSrc&&!video.currentSrc.endsWith(PROGRAMS[index].src))return;
    const at=schedule(now());
    if(at.index!==index){tune(at);return;}
    if(Math.abs(video.currentTime-at.elapsedMs/1000)>.1)seek(at.elapsedMs/1000);
  });
  video.addEventListener('playing',()=>{loading=false;stalled=false;});
  video.addEventListener('waiting',()=>{stalled=true;});
  video.addEventListener('pause',()=>{
    if(active&&!loading&&!finished&&!video.ended&&video.paused) leave('Paused. Join again to catch the current moment.');
  });
  video.addEventListener('ended',()=>{finished=true;tick();});
  video.addEventListener('error',()=>{
    if(active&&video.error) leave('This title could not load. Join again to retry the channel, or play a title on demand.');
  });
  document.addEventListener('play',event=>{
    if(active&&event.target!==video&&event.target?.tagName==='VIDEO') leave('UTC channel stopped because another video started.');
  },true);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
  window.setInterval(tick,500);
  tick();
})();
