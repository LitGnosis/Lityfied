(() => {
  'use strict';
  // Adult catalog routes only: never mount or inspect storage on a family page,
  // even if adult markup or this script is accidentally included there.
  if (!['/arcade', '/play', '/universe/arcade.html'].includes(window.location.pathname)) return;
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
  // Adult catalog-only shortcuts. Opt-in, local-only and no tracking: the
  // stored values must match known current first-party game launch links.
  const recent=document.getElementById('arcade-recent');
  const recentOpt=document.getElementById('arcade-recent-opt');
  const recentClear=document.getElementById('arcade-recent-clear');
  const recentList=document.getElementById('arcade-recent-list');
  const recentStatus=document.getElementById('arcade-recent-status');
  if(recent&&recentOpt&&recentClear&&recentList&&recentStatus){
    const key='lityfied.arcade.recent.v1',limit=8,known=new Map();
    for(const game of games){
      const title=game.querySelector('h3')?.textContent?.trim();
      if(!title)continue;
      const links=[...game.querySelectorAll('a.btn[href]')].filter(a=>{
        const href=a.getAttribute('href')||'';
        return /^\/(?!\/)[a-z0-9._\/-]+$/i.test(href)&&!href.includes('..')&&!/(?:^|\/)(family|lil[-_]?lit|glowville|lantern-valley)(?:[.\/_-]|$)/i.test(href);
      });
      for(const a of links){
        const href=a.getAttribute('href'),label=a.textContent.trim();
        const name=links.length>1&&!label.toLowerCase().includes(title.toLowerCase())?title+' · '+label:title;
        known.set(href,name);
      }
    }
    let saved={enabled:false,opened:[]};
    function read(){
      try{
        const raw=localStorage.getItem(key);
        if(!raw||raw.length>16384)return {enabled:false,opened:[]};
        const data=JSON.parse(raw);
        if(data?.enabled!==true||!Array.isArray(data.opened))return {enabled:false,opened:[]};
        return {enabled:true,opened:[...new Set(data.opened.filter(href=>typeof href==='string'&&known.has(href)))].slice(0,limit)};
      }catch{return {enabled:false,opened:[]};}
    }
    function draw(message){
      recent.hidden=false;
      recentOpt.setAttribute('aria-pressed',String(saved.enabled));
      recentOpt.textContent=saved.enabled?'Disable recent games':'Enable recent games';
      recentClear.hidden=!saved.enabled;
      recentClear.disabled=saved.opened.length===0;
      recentList.replaceChildren(...saved.opened.map((href,i)=>{
        const li=document.createElement('li'),a=document.createElement('a');
        a.className='btn';a.href=href;a.textContent=known.get(href);
        if(i===0)a.classList.add('arcade-recent-latest');
        li.append(a);return li;
      }));
      recentList.hidden=!saved.enabled||saved.opened.length===0;
      recentStatus.textContent=message||(saved.enabled?(saved.opened.length?'Open any shortcut to return to its game.':'Enabled. Select a game to add your first shortcut.'):'Off by default.');
    }
    function write(next,message){
      try{
        if(next.enabled)localStorage.setItem(key,JSON.stringify(next));
        else localStorage.removeItem(key);
        saved=next;draw(message);return true;
      }catch{
        draw('This browser did not allow the requested storage change. No change was confirmed.');
        return false;
      }
    }
    function remember(event){
      if(!saved.enabled||event.defaultPrevented||(event.type==='auxclick'&&event.button!==1))return;
      const href=event.target.closest('a.btn[href]')?.getAttribute('href');
      if(!known.has(href))return;
      write({enabled:true,opened:[href,...saved.opened.filter(v=>v!==href)].slice(0,limit)});
    }
    recentOpt.addEventListener('click',()=>{
      if(saved.enabled)write({enabled:false,opened:[]},'Disabled. Local shortcut history cleared.');
      else write({enabled:true,opened:[]},'Enabled. Select a game to add your first shortcut.');
    });
    recentClear.addEventListener('click',()=>{
      if(saved.enabled)write({enabled:true,opened:[]},'Local shortcut history cleared.');
    });
    for(const host of [grid,recentList]){host.addEventListener('click',remember);host.addEventListener('auxclick',remember);}
    function refresh(){saved=read();draw();}
    window.addEventListener('pageshow',refresh);
    window.addEventListener('storage',event=>{if(event.key===key||event.key===null)refresh();});
    refresh();
  }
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
  // Avoid wasting GPU/decoder resources when the adult lobby is off-screen.
  if(typeof IntersectionObserver==='function'){
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(!entry.isIntersecting)previews.find(p=>p.game===entry.target)?.stop();
    },{threshold:.05});
    for(const preview of previews)observer.observe(preview.game);
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)for(const preview of previews)preview.stop();
  });
  window.addEventListener('pagehide',()=>{for(const preview of previews)preview.stop();});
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

