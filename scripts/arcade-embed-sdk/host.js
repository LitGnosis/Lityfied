(() => {
  'use strict';
  const cfg=Object.freeze(window.LITYFIED_HOST_CONFIG);
  if(!cfg||location.origin!==cfg.hostOrigin){document.querySelector('#status').textContent='This build must be served from its approved host origin.';return;}
  const title=document.querySelector('#game'), holder=document.querySelector('#game-frame'), status=document.querySelector('#status'), metrics=document.querySelector('#metrics'), total=document.querySelector('#play-count');
  let frame=null,session=null,selected=null,ready=false,observed=false,count=0;
  const send=(command,extra={})=>frame?.contentWindow.postMessage({sdk:'lityfied-evaluation',version:1,game:selected,session,command,...extra},cfg.gameOrigin);
  window.addEventListener('message',e=>{
    if(!frame||e.source!==frame.contentWindow||e.origin!==cfg.gameOrigin)return;
    const d=e.data;
    if(!d||d.sdk!=='lityfied-evaluation'||d.version!==1||d.game!==selected||d.session!==session)return;
    if(d.event==='ready'&&!ready){ready=true;status.textContent='Verified evaluation bridge ready';send('metrics',{enabled:metrics.checked});}
    if(d.event==='play-start'&&ready&&metrics.checked&&!observed){observed=true;total.textContent=String(++count);}
  });
  document.querySelector('#load').addEventListener('click',()=>{
    selected=title.value;if(!cfg.games.includes(selected))return;
    session=null;
    ready=false;observed=false;
    frame=document.createElement('iframe');frame.title='Adult game evaluation: '+selected;
    frame.setAttribute('sandbox','allow-scripts allow-same-origin');frame.setAttribute('allow','fullscreen');
    frame.referrerPolicy='no-referrer';const current=frame;
    frame.addEventListener('load',()=>{
      if(frame!==current)return;
      session=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
      ready=false;observed=false;
      status.textContent='Waiting for origin-verified game bridge…';
      send('hello');
    });
    frame.src=cfg.gameOrigin+'/'+selected+'/index.html';holder.replaceChildren(frame);
    status.textContent='Waiting for origin-verified game bridge…';
  });
  metrics.addEventListener('change',()=>{if(!metrics.checked){count=0;total.textContent='0';}if(ready)send('metrics',{enabled:metrics.checked});});
})();
