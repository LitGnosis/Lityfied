// Adult-only public game links; no tracking, storage, account access or network request.
(() => {
  const ids = new Set(['fog-drift','tower-of-illusions','boundary-blitz','sovereign-aura']);
  const match = location.pathname.match(/^\/universe\/games\/([a-z-]+)\/index\.html$/);
  if (!match || !ids.has(match[1])) return;
  const slug=match[1], gameName=({'fog-drift':'Fog Drift','tower-of-illusions':'Tower of Illusions','boundary-blitz':'Boundary Blitz Tactical Duel','sovereign-aura':'Sovereign Aura'})[slug], base='https://lityfied.com', view=base+'/arcade/play/'+slug;
  const embedded=window.top!==window.self;
  const node=document.createElement(embedded?'p':'section');node.className='arcade-share';
  const link=document.createElement('a');link.textContent='More at Lityfied Arcade';link.href=base+'/arcade';link.target='_blank';link.rel='noopener noreferrer';
  const full=document.createElement('button');full.type='button';full.textContent='Fullscreen';if(!document.documentElement.requestFullscreen||!document.exitFullscreen)full.hidden=true;full.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{full.textContent='Fullscreen unavailable';}});document.addEventListener('fullscreenchange',()=>{full.textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen';});if(embedded){node.append(full,link);document.body.append(node);return;}
  // Keep the existing single fullscreen control within reach of canvas players.
  // The compact timed card duel retains its original lower share controls.
  const toolbar=slug==='tower-of-illusions'?document.querySelector('.tools'):slug==='boundary-blitz'?null:document.querySelector('.toolbar');
  if(toolbar&&!full.hidden){const hint=toolbar.querySelector('span');if(hint)toolbar.insertBefore(full,hint);else toolbar.append(full);}
  const h=document.createElement('h2');h.textContent='Play together, share the challenge';
  const hint=document.createElement('p');hint.textContent='Public adult game link and sandboxed embed for the existing browser title only. Scores are not verified or synchronized. Embedding does not grant redistribution, resale or commercial licensing rights.';
  const mk=(label,value)=>{const l=document.createElement('label');l.textContent=label;const field=document.createElement('textarea');field.setAttribute('aria-label',label);field.readOnly=true;field.rows=2;field.value=value;field.addEventListener('focus',()=>field.select());const button=document.createElement('button');button.type='button';button.textContent='Copy';button.setAttribute('aria-label','Copy '+label);button.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(value);button.textContent='Copied';}catch{field.focus();field.select();button.textContent='Selected — copy manually';}});l.append(field,button);node.append(l);};
  node.append(h,hint);
  const isLevel=slug==='tower-of-illusions', key=isLevel?'level':'score', parameter=isLevel?'level':'score';
  const target=new URLSearchParams(location.search).get('challenge');
  if(target&&/^[0-9]{1,9}$/.test(target)){
    const n=Number(target);if(n<=(isLevel?20:999999999)){
      const note=document.createElement('p');note.textContent="Friend's shared "+parameter+" target: "+n+" (unverified).";node.append(note);
    }
  }
  mk('Challenge a friend (game link)',view);
  const scoreButton=document.createElement('button');scoreButton.type='button';scoreButton.textContent=isLevel?'Share current level':'Beat my score · share current score';
  const scoreLink=document.createElement('textarea');scoreLink.rows=2;scoreLink.readOnly=true;scoreLink.hidden=true;scoreLink.setAttribute('aria-label','Share challenge URL');scoreLink.addEventListener('focus',()=>scoreLink.select());
  scoreButton.addEventListener('click',async()=>{const rendered=document.getElementById(key)?.textContent?.replace(/,/g,'')||'';const match=rendered.match(/\d{1,9}/);if(!match){scoreButton.textContent='Play first';return;}const n=Number(match[0]);const url=view+'?challenge='+Math.min(n,isLevel?20:999999999);scoreLink.hidden=false;scoreLink.value=url;try{await navigator.clipboard.writeText(url);scoreButton.textContent='Challenge copied (unverified)';}catch{scoreLink.focus();scoreLink.select();scoreButton.textContent='Challenge selected — copy manually';}});
  node.append(scoreButton,scoreLink);
  mk('Embed code (adult/general audience sites only)','<iframe src="'+base+'/universe/games/'+slug+'/index.html" title="'+gameName+' — Lityfied Arcade" width="800" height="600" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" allow="fullscreen" style="border:0;max-width:100%"></iframe>');
  if(!full.parentNode)node.append(full);node.append(link);document.body.append(node);
})();

