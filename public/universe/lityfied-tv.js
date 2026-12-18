(() => {
  'use strict';
  const root = document.getElementById('lityfied-tv');
  if (!root) return;
  const byId = id => root.querySelector('#'+id);
  const player = byId('lityfied-tv-player'), caption = byId('lityfied-tv-caption-language'),
    language = byId('lityfied-tv-metadata-language'), status = byId('lityfied-tv-status'),
    playing = byId('lityfied-tv-now'), direct = byId('lityfied-tv-direct'),
    continuous = byId('lityfied-tv-continuous'), controls = byId('lityfied-tv-controls'),
    catalog = byId('lityfied-tv-catalog'), picker = byId('lityfied-tv-language'),
    local = byId('lityfied-tv-description'), name = byId('lityfied-tv-local-title'),
    summary = byId('lityfied-tv-local-summary');
  const buttons = [...root.querySelectorAll('button[data-tv-program]')];
  if (![player,caption,language,status,playing,direct,continuous,controls,catalog,picker,local,name,summary].every(Boolean)) return;
  let entries;
  try { entries = JSON.parse(catalog.textContent); } catch { return; }
  const safePath = p => typeof p==='string' && /^\/universe\/[a-z0-9./_-]+$/i.test(p) && !p.includes('..');
  if (!Array.isArray(entries) || entries.length!==buttons.length ||
      !entries.every(e=>e && safePath(e.media) && Number.isFinite(e.durationSeconds) &&
        (!e.poster||safePath(e.poster)) && Array.isArray(e.tracks) &&
        e.tracks.every(t=>safePath(t.src)&&['captions','subtitles'].includes(t.kind)))) return;
  const poster=player.poster;
  let active = 0, request = 0, errors = 0;
  const storage = (option,key,valid) => {
    try {
      const value=localStorage.getItem('lityfied.tv.'+key);
      if (valid.includes(value)) option.value=value;
    } catch {}
    option.addEventListener('change',()=>{
      try { localStorage.setItem('lityfied.tv.'+key,option.value); } catch {}
    });
  };
  storage(caption,'caption.v1',['off','en','es']);
  storage(language,'metadata.v1',['en','es']);
  function syncTracks(){
    const wanted=caption.value;
    for (const track of player.textTracks) track.mode=track.language===wanted?'showing':'disabled';
  }
  function copy(){
    const entry=entries[active];
    const t=entry.localizations?.[language.value]||entry.localizations?.en;
    if (!t) return;
    local.lang=language.value;
    name.textContent=t.title;
    summary.textContent=' '+(t.description||'');
    const suffix=language.value==='es'?' segundos':' seconds';
    playing.textContent=t.title+' · '+entry.durationSeconds+suffix;
    direct.href=entry.media;
  }
  function installTracks(entry){
    player.querySelectorAll('track').forEach(node=>node.remove());
    for(const item of entry.tracks){
      const node=document.createElement('track');
      node.kind=item.kind;
      node.srclang=item.language;
      node.label=item.label;
      node.src=item.src;
      player.append(node);
    }
  }
  function choose(i){
    const entry=entries[i];if(!entry)return;
    const id=++request;
    if (i!==active || player.error) {
      player.pause();
      active=i;
      player.poster=entry.poster||poster;
      player.src=entry.media;
      installTracks(entry);
      player.load();
      syncTracks();
    } else if (player.ended) player.currentTime=0;
    copy();
    buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)));
    status.textContent=(language.value==='es'?'Selección: ':'Selected: ')+name.textContent+'.';
    const before=errors;
    const attempt=player.play();
    if(attempt) attempt.catch(err=>{
      if(id!==request||errors!==before||err.name==='AbortError')return;
      status.textContent=language.value==='es'?'Pulsa reproducir en el reproductor.':'Press play in the video player.';
    });
  }
  caption.addEventListener('change',syncTracks);
  language.addEventListener('change',copy);
  player.addEventListener('loadedmetadata',syncTracks);
  player.addEventListener('loadstart',syncTracks);
  buttons.forEach((b,i)=>b.addEventListener('click',()=>choose(i)));
  player.addEventListener('ended',()=>{
    if(continuous.checked)choose((active+1)%entries.length);
    else status.textContent=(language.value==='es'?'Terminó: ':'Finished: ')+name.textContent+'.';
  });
  player.addEventListener('error',()=>{
    errors++;
    status.textContent=language.value==='es'?'No se pudo cargar el video. Prueba el enlace directo o elige otro título.':'This video could not load. Try the direct link or choose another title.';
  });
  document.addEventListener('play',event=>{
    const other=event.target;
    if(String(other.tagName).toUpperCase()!=='VIDEO')return;
    if(other===player)document.querySelectorAll('video').forEach(video=>{if(video!==player&&!video.paused)video.pause();});
    else if(!player.paused)player.pause();
  },true);
  controls.hidden=false;
  picker.hidden=false;
  copy();
  syncTracks();
})();
