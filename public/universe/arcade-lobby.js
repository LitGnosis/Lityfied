(() => {
  'use strict';
  const bar = document.getElementById('arcade-filters');
  const grid = document.getElementById('continuum-games');
  const status = document.getElementById('arcade-count');
  const searchBox = document.getElementById('arcade-search-box');
  const search = document.getElementById('arcade-search');
  const clear = document.getElementById('arcade-clear-search');
  const empty = document.getElementById('arcade-empty');
  if (!bar || !grid || !status) return;
  const games = [...grid.querySelectorAll(':scope > article[data-game-type]')];
  const filters = [...bar.querySelectorAll('button[data-filter]')];
  if (!games.length) return;
  bar.hidden = false;status.hidden = false;
  if(searchBox)searchBox.hidden=false;
  let active = 'all';
  const matchMediaSafe = query => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  const previews = [];
  for(const game of games){
    const preview = game.querySelector('button[data-arcade-preview]');
    const image = game.querySelector('figure img');
    const label = game.querySelector('.arcade-preview-note');
    if(!preview || !image || !label)continue;
    preview.hidden = false;
    const original = image.getAttribute('src'), animated = preview.dataset.arcadePreview;
    let pinned = false, playing = false, failed = false;
    const stop = () => {playing=false;pinned=false;image.src=original;preview.setAttribute('aria-pressed','false');preview.textContent='Preview actual play';label.hidden=true;};
    const play = () => {
      if(failed||game.hidden)return;
      for(const item of previews)if(item.game!==game)item.stop();
      playing=true;image.src=animated;preview.setAttribute('aria-pressed','true');preview.textContent='Stop preview';label.hidden=false;
    };
    image.addEventListener('error',()=>{if(playing){failed=true;stop();preview.hidden=true;}});
    preview.addEventListener('click',()=>{if(playing){stop();return;}pinned=true;play();});
    // Explicit touch/keyboard activation always remains available. Automatic preview
    // runs only on real hover-capable devices without a reduced-motion preference.
    game.addEventListener('pointerenter',()=>{if(matchMediaSafe('(hover: hover)')&&!matchMediaSafe('(prefers-reduced-motion: reduce)')&&!pinned)play();});
    game.addEventListener('pointerleave',()=>{if(!pinned)stop();});
    preview.addEventListener('keydown',e=>{if(e.key==='Escape')stop();});
    previews.push({game,stop});
  }
  function render(){
    let shown = 0;
    const query=(search?.value||'').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    for(const game of games){
      const category=active==='all'||game.dataset.gameType.split(/\s+/).includes(active);
      const text=(game.querySelector('h3')?.textContent+' '+game.textContent).toLocaleLowerCase();
      game.hidden=!(category&&query.every(word=>text.includes(word)));
      if(game.hidden)previews.find(p=>p.game===game)?.stop();
      shown+=Number(!game.hidden);
    }
    for(const button of filters)button.setAttribute('aria-pressed',String(button.dataset.filter===active));
    status.textContent=shown===1?'1 game shown':shown+' games shown';
    if(empty)empty.hidden=shown!==0;
  }
  for(const button of filters)button.addEventListener('click',()=>{active=button.dataset.filter;render();});
  search?.addEventListener('input',render);
  clear?.addEventListener('click',()=>{if(search){search.value='';search.focus();render();}});
  render();
})();
