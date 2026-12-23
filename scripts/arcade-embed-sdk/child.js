(() => {
  'use strict';
  const cfg = Object.freeze(window.LITYFIED_EMBED_CONFIG);
  if (!cfg || parent === window || location.origin !== cfg.gameOrigin) return;
  let session = null, metrics = false, started = false;
  const send = event => {
    if (session) parent.postMessage({sdk:'lityfied-evaluation',version:1,game:cfg.game,session,event},cfg.hostOrigin);
  };
  window.addEventListener('message', e => {
    if(e.source!==parent || e.origin!==cfg.hostOrigin) return;
    const d=e.data;
    if(!d||d.sdk!=='lityfied-evaluation'||d.version!==1||d.game!==cfg.game||typeof d.session!=='string'||!/^[a-f0-9]{32}$/.test(d.session))return;
    if(d.command==='hello' && session===null){session=d.session;send('ready');}
    if(d.session!==session)return;
    if(d.command==='metrics'&&typeof d.enabled==='boolean')metrics=d.enabled;
  });
  // The private exporter inserts one event at the proven game start/move
  // handler only. No public source, account, save, or score payload is exported.
  window.addEventListener('lityfied-eval-play-start',()=>{
    if(metrics&&!started){started=true;send('play-start');}
  });
})();
