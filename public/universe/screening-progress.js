'use strict';
(() => {
  const PANEL = document.querySelector('[data-screening-progress]');
  if (!PANEL) return;
  const CATALOG = Object.freeze({
    'programming-episode-one': Object.freeze({title:'The Programming — The Signal Beneath the Signal',duration:224.833}),
    'borrowed-door': Object.freeze({title:'The Borrowed Door',duration:34}),
    'studio-ident': Object.freeze({title:'Lityfied Studio Ident',duration:19.008}),
    'programming-teaser': Object.freeze({title:'The Programming — Development Teaser',duration:28.01}),
    'vespera-seventh-window': Object.freeze({title:'Vespera and the Seventh Window',duration:60})
  });
  const KEY = 'lityfied.screening-progress.v1';
  const STORAGE_DAYS = 90;
  const DAY = 86400000;
  const id = PANEL.dataset.titleId;
  const ownedId = typeof id === 'string' && Object.hasOwn(CATALOG,id) ? id : null;
  const video = ownedId ? document.querySelector('video[data-screening-title]') : null;
  const remember=PANEL.querySelector('[data-remember]'), clear=PANEL.querySelector('[data-clear-progress]'),
    results=PANEL.querySelector('[data-progress-list]'), status=PANEL.querySelector('[data-progress-status]'),
    recent=PANEL.querySelector('[data-recent-list]'), clearRecent=PANEL.querySelector('[data-clear-recent]'), recentRemember=PANEL.querySelector('[data-recent-remember]'),
    resume=PANEL.querySelector('[data-resume-title]'), restart=PANEL.querySelector('[data-restart-title]');
  if (!remember||!clear||!results||!status||(ownedId&&(!video||!resume||!restart))) return;
  const blank=()=>({enabled:false,positions:Object.create(null),recentEnabled:false,recent:Object.create(null)});
  function sanitize(raw, now=Date.now()) {
    const state=blank();
    if (raw?.enabled!==true) return state;
    state.enabled=true;state.recentEnabled=raw.recentEnabled===true;
    for (const name of Object.keys(CATALOG)) {
      const done=raw.recent?.[name];
      if(state.recentEnabled&&Number.isFinite(done)&&done<=now+60000&&done>=now-STORAGE_DAYS*DAY)state.recent[name]=done;
      const row=raw.positions?.[name];
      if (!row||!Number.isInteger(row.second)||row.second<3||
          row.second>Math.floor(CATALOG[name].duration-2)||!Number.isFinite(row.updatedAt)||
          row.updatedAt>now+60000||row.updatedAt<now-STORAGE_DAYS*DAY) continue;
      state.positions[name]={second:row.second,updatedAt:row.updatedAt};
    }
    return state;
  }
  let state=blank(), unavailable=false, lastWritten=null, pendingSeek=null, resetUntilPlayback=false;
  function read() {
    try { return sanitize(JSON.parse(window.localStorage.getItem(KEY)||'null')); }
    catch { return blank(); }
  }
  function fail() {
    state=blank(); unavailable=true; pendingSeek=null; render();
    status.textContent='Browser saving is unavailable. Viewing still works. To remove existing data, clear this site’s browser data.';
    return false;
  }
  function write(next) {
    try { window.localStorage.setItem(KEY,JSON.stringify(next)); state=next; return true; }
    catch { return fail(); }
  }
  function disable() {
    state=blank(); pendingSeek=null; lastWritten=null;
    try { window.localStorage.removeItem(KEY); return true; }
    catch {
      try { window.localStorage.setItem(KEY,JSON.stringify({enabled:false})); return true; }
      catch {return fail();}
    }
  }
  const format=second=>Math.floor(second/60)+':'+String(second%60).padStart(2,'0');
  function render() {
    remember.checked=state.enabled; remember.disabled=unavailable; clear.disabled=unavailable;
    const row=ownedId&&state.positions[ownedId];
    if(resume){ resume.hidden=!row; resume.textContent=row?'Continue at '+format(row.second):'Continue saved title'; }
    if(restart)restart.hidden=!row;
    const rows=Object.keys(state.positions).sort((a,b)=>state.positions[b].updatedAt-state.positions[a].updatedAt);
    clear.hidden=!rows.length; results.replaceChildren();
    for(const name of rows){
      const item=document.createElement('li'), link=document.createElement('a'), detail=document.createElement('span'), remove=document.createElement('button');
      link.href='/universe/watch-'+name+'.html';link.textContent=CATALOG[name].title;
      detail.textContent='Saved at '+format(state.positions[name].second)+' · '+Math.floor(state.positions[name].second/CATALOG[name].duration*100)+'%';
      remove.type='button';remove.textContent='Remove';remove.setAttribute('aria-label','Remove saved position for '+CATALOG[name].title);
      remove.addEventListener('click',()=>{
        if(forget(name)){render();remember.focus();status.textContent='Removed saved position for '+CATALOG[name].title+'.';}
      });
      // Adult Watch app cards reuse the existing opted-in progress row, not a
      // new tracking stream. Title pages keep their existing list layout.
      if(!ownedId&&['/watch','/universe/tv.html'].includes(location.pathname)){
        const posters={'programming-episode-one':'stream-programming.webp','borrowed-door':'stream-borrowed.webp','vespera-seventh-window':'stream-vespera.webp','studio-ident':'ident.webp','programming-teaser':'hero-studio.webp'};
        const art=document.createElement('img');art.className='watch-app-progress-art';art.src='/universe/studio-front/'+posters[name];art.alt='';art.loading='lazy';art.decoding='async';art.width=320;art.height=180;
        const bar=document.createElement('progress');bar.className='watch-app-progress-bar';bar.max=100;bar.value=Math.floor(state.positions[name].second/CATALOG[name].duration*100);bar.setAttribute('aria-label','Playback progress for '+CATALOG[name].title);
        item.append(art,link,bar,detail,remove);
      }else item.append(link,detail,remove);
      results.append(item);
    }
    if(!rows.length){const li=document.createElement('li');li.textContent=state.enabled?'No unfinished titles saved yet.':'Turn on saving to build your list.';results.append(li);}
    if(recent&&clearRecent&&recentRemember){
      recentRemember.checked=state.recentEnabled;recentRemember.disabled=unavailable||!state.enabled;
      recent.replaceChildren();const history=Object.keys(state.recent).sort((a,b)=>state.recent[b]-state.recent[a]);
      clearRecent.hidden=!history.length;clearRecent.disabled=unavailable;
      for(const name of history){const li=document.createElement('li'),link=document.createElement('a'),detail=document.createElement('span');link.href='/universe/watch-'+name+'.html';link.textContent=CATALOG[name].title;detail.textContent='Playback reached the end';li.append(link,detail);recent.append(li);}
      if(!history.length){const li=document.createElement('li');li.textContent=state.recentEnabled?'No recent finished titles yet.':'Enable recently watched separately to remember titles that reach the end.';recent.append(li);}
    }
  }
  // Read the latest shared opt-in state immediately before every update. A tab
  // cannot recreate saved data after another tab has disabled local saving.
  function latest() {
    if(unavailable) return null;
    const current=read();
    if(!current.enabled) {state=current;render();return null;}
    return current;
  }
  function forget(name) {
    const current=latest();if(!current)return false;
    delete current.positions[name];if(name===ownedId){lastWritten=null;pendingSeek=null;resetUntilPlayback=true;}return write(current);
  }
  state=read();render();PANEL.hidden=false;
  remember.addEventListener('change',()=>{
    if(remember.checked){
      unavailable=false;
      const current=read();current.enabled=true;
      if(write(current)){resetUntilPlayback=false;lastWritten=null;render();status.textContent='Saving enabled for this browser only.';capture(true);}
    }else if(disable()){render();status.textContent='Saving is off and all title-page positions and recent titles are cleared.';}
  });
  clear.addEventListener('click',()=>{
    const current=latest();if(!current)return;
    current.positions=Object.create(null);lastWritten=null;pendingSeek=null;resetUntilPlayback=true;
    if(write(current)){render();remember.focus();status.textContent='All saved title-page positions cleared.';}
  });
  recentRemember?.addEventListener('change',()=>{
    const current=latest();if(!current)return;
    current.recentEnabled=recentRemember.checked;
    if(!current.recentEnabled)current.recent=Object.create(null);
    if(write(current)){render();status.textContent=current.recentEnabled?'Recently watched enabled on this browser.':'Recently watched disabled and cleared.';}
  });
  clearRecent?.addEventListener('click',()=>{
    const current=latest();if(!current)return;
    current.recent=Object.create(null);
    if(write(current)){render();remember.focus();status.textContent='Recently watched titles cleared.';}
  });
  window.addEventListener('storage',event=>{
    if(event.key!==KEY&&event.key!==null)return;
    const previous=ownedId&&state.positions[ownedId];state=read();
    if(previous&&!state.positions[ownedId])resetUntilPlayback=true;
    lastWritten=null;pendingSeek=null;render();
  });
  function capture(force=false){
    if(!video||!state.enabled||video.error||video.readyState<1||video.seeking||resetUntilPlayback)return;
    if(!Number.isFinite(video.duration)||Math.abs(video.duration-CATALOG[ownedId].duration)>1)return;
    const sec=Math.floor(video.currentTime), row=state.positions[ownedId];
    if(video.ended||video.currentTime>=video.duration-2){
      if(row&&forget(ownedId))render();return;
    }
    if(!Number.isFinite(sec)||sec<3||sec===lastWritten||(!force&&lastWritten!==null&&Math.abs(sec-lastWritten)<5))return;
    const current=latest();if(!current)return;
    current.positions[ownedId]={second:sec,updatedAt:Date.now()};
    if(write(current)){lastWritten=sec;
      // Avoid replacing a focused control during playback.
      if(!results.contains(document.activeElement))render();
    }
  }
  if(!video)return;
  const rate=document.querySelector('[data-screening-rate]'), captions=document.querySelector('[data-screening-captions]');
  if(rate){
    rate.addEventListener('change',()=>{const v=Number(rate.value);if([.75,1,1.25,1.5].includes(v))video.playbackRate=v;});
    video.addEventListener('ratechange',()=>{rate.value=[.75,1,1.25,1.5].includes(video.playbackRate)?String(video.playbackRate):'';});
  }
  if(captions){
    const tracks=Array.from(video.textTracks).filter(t=>t.kind==='captions'||t.kind==='subtitles');
    for(const [index,track] of tracks.entries()){
      const option=document.createElement('option');option.value=String(index);option.textContent=track.label||track.language;captions.append(option);
    }
    captions.hidden=!tracks.length;
    const sync=()=>{const i=tracks.findIndex(t=>t.mode==='showing');captions.value=i<0?'off':String(i);};
    captions.addEventListener('change',()=>{for(const [index,track] of tracks.entries())track.mode=String(index)===captions.value?'showing':'disabled';});
    video.textTracks.addEventListener('change',sync);sync();
  }
  const viewing=document.querySelector('[data-screening-controls]');if(viewing)viewing.hidden=false;
  const setPosition=second=>{
    if(video.readyState<1){pendingSeek=second;return;}
    if(!Number.isFinite(video.duration)||second>=video.duration-1)return;
    try {video.currentTime=second;pendingSeek=null;status.textContent='Playback position set to '+format(second)+'. Use the player to start watching.';}
    catch {status.textContent='Could not seek. Choose a position in the video player.';}
  };
  resume.addEventListener('click',()=>{
    const current=latest(); const row=current?.positions[ownedId];if(!row)return;
    resetUntilPlayback=false;setPosition(row.second);video.focus();
  });
  restart.addEventListener('click',()=>{
    if(forget(ownedId)){resetUntilPlayback=true;video.pause();setPosition(0);render();status.textContent='Saved position removed. Start from the beginning.';video.focus();}
  });
  video.addEventListener('loadedmetadata',()=>{if(pendingSeek!==null)setPosition(pendingSeek);});
  video.addEventListener('play',()=>{resetUntilPlayback=false;});
  video.addEventListener('timeupdate',()=>capture());
  video.addEventListener('seeked',()=>capture(true));
  video.addEventListener('pause',()=>capture(true));
  video.addEventListener('ended',()=>{
    if(!state.enabled||!video.ended||!Number.isFinite(video.duration)||Math.abs(video.duration-CATALOG[ownedId].duration)>1)return;
    const current=latest();if(!current)return;
    delete current.positions[ownedId];if(current.recentEnabled)current.recent[ownedId]=Date.now();
    lastWritten=null;pendingSeek=null;resetUntilPlayback=true;
    if(write(current)){render();status.textContent=current.recentEnabled?'Playback reached the end. Saved locally in recently watched.':'Finished. Your saved position was removed.';}
  });
  window.addEventListener('pagehide',()=>capture(true));
})();
