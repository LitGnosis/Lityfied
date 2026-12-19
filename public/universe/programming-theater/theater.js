(() => {
 'use strict';
 const $=id=>document.getElementById(id), catalog=window.LityfiedTheaterScreenings, video=$('screen-video');
 if(!catalog||!video)return;
 const helper=window.CinemaPlayer ? new window.CinemaPlayer(video) : null;
 let current='programming',directOnly=false;
 function select(key){
  current=key;const item=catalog[key];video.pause();
  $('screen-title').textContent=item.title;$('screen-format').textContent=item.format;
  $('other').textContent=key==='programming'?'Watch The Borrowed Door instead':'Return to The Programming';
  $('direct').href=item.mp4;video.poster=item.poster;video.querySelectorAll('track').forEach(t=>t.remove());
  if(item.captions){const t=document.createElement('track');t.kind='captions';t.src=item.captions;t.srclang='en';t.label='English';video.append(t);}
  const external=$('external-screen');
  const externalURL=typeof item.external==='string' && /^https:\/\/(?:www\.youtube\.com\/watch\?v=[\w-]{11}|archive\.org\/details\/[a-z0-9._-]+)$/i.test(item.external);
  external.hidden=!externalURL;if(externalURL)external.href=item.external;
  $('delivery').hidden=!item.manifest||!helper;
  $('delivery').setAttribute('aria-pressed',String(directOnly));
  $('delivery').textContent=directOnly?'Use adaptive stream':'Use direct MP4';
  if(helper)helper.load({mp4:item.mp4,manifest:directOnly?undefined:item.manifest});else {video.src=item.mp4;video.load();}
 }
 $('other').addEventListener('click',()=>{directOnly=false;select(current==='programming'?'borrowed':'programming');});
 $('delivery').addEventListener('click',()=>{if(!catalog[current].manifest)return;directOnly=!directOnly;select(current);if(directOnly)$('screen-format').textContent='Direct MP4. Press play to continue.';});
 $('lights').addEventListener('click',()=>{const btn=$('lights'),dim=btn.getAttribute('aria-pressed')!=='true';btn.setAttribute('aria-pressed',String(dim));btn.textContent=dim?'Restore theater lights':'Dim theater lights';document.body.toggleAttribute('data-theater-dim',dim);});
 const panel=$('panel'), reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
 panel.addEventListener('pointermove',ev=>{if(reduceMotion.matches||ev.pointerType==='touch')return;const r=panel.getBoundingClientRect();panel.style.setProperty('--px',((ev.clientX-r.left)/r.width-.5)*12+'px');panel.style.setProperty('--py',((ev.clientY-r.top)/r.height-.5)*7+'px');});
 panel.addEventListener('pointerleave',()=>{panel.style.setProperty('--px','0px');panel.style.setProperty('--py','0px');});
 video.addEventListener('ended',()=>{
  if(current!=='programming'||!Number.isFinite(video.duration)||video.duration<10)return;
  let viewed=0;for(let i=0;i<video.played.length;i++)viewed+=video.played.end(i)-video.played.start(i);
  if(viewed>=video.duration*.85) window.LityfiedScouter?.record('theater:programming-complete');
 });
 const acts=window.LityfiedTheaterActs;
 let act=0,timer=null,cycling=false,sound=false,speech=null;
 function note(){
  if(!sound||speech?.state!=='running')return;
  const oscillator=speech.createOscillator(),gain=speech.createGain(),now=speech.currentTime;
  oscillator.type='sine';oscillator.frequency.value=[196,246.94,293.66][act];
  gain.gain.setValueAtTime(.035,now);gain.gain.exponentialRampToValueAtTime(.001,now+.35);
  oscillator.connect(gain);gain.connect(speech.destination);oscillator.start(now);oscillator.stop(now+.36);
 }
 function syncCycle(){
  clearTimeout(timer);$('cycle').setAttribute('aria-pressed',String(cycling));
  $('cycle').textContent=cycling?'Pause auto-advance':'Auto-advance';
  if(cycling)timer=setTimeout(()=>{
   if(act<acts.length-1){act++;render(true);}else{cycling=false;syncCycle();$('comic-status').textContent='End of this motion comic.';}
  },12000);
 }
 function render(tone=false){
  const {image:src,title,text:copy}=acts[act];$('art').src=src;$('act-name').textContent=title;$('act-copy').textContent=copy;
  $('act-count').textContent='ACT '+(act+1)+' OF '+acts.length;
  $('previous').disabled=act===0;$('next').disabled=act===acts.length-1;
  $('comic-status').textContent='Act '+(act+1)+': '+title;
  $('panel').removeAttribute('data-motion');
  requestAnimationFrame(()=>{if(!$('comic').hidden)$('panel').dataset.motion='true';});
  if(tone)note();syncCycle();
 }
 function show(mode){
  const comic=mode==='comic';
  if(comic)video.pause();else{cycling=false;syncCycle();}
  $('comic').hidden=!comic;$('screen').hidden=comic;
  $('choose-comic').setAttribute('aria-pressed',String(comic));$('choose-screen').setAttribute('aria-pressed',String(!comic));
  if(comic)render();
 }
 $('choose-screen').addEventListener('click',()=>show('screen'));$('choose-comic').addEventListener('click',()=>show('comic'));
 $('previous').addEventListener('click',()=>{if(act>0){act--;render(true);if(act===0)$('next').focus();}});
 $('next').addEventListener('click',()=>{if(act<acts.length-1){act++;render(true);if(act===acts.length-1)$('previous').focus();}});
 $('cycle').addEventListener('click',()=>{cycling=!cycling;if(cycling&&act===acts.length-1){act=0;render();}else syncCycle();});
 $('sound').addEventListener('click',async()=>{
  if(sound)sound=false;else{try{const Audio=window.AudioContext||window.webkitAudioContext;speech??=new Audio();await speech.resume();sound=true;note();}catch{sound=false;$('comic-status').textContent='Sound unavailable. The comic works without it.';}}
  $('sound').setAttribute('aria-pressed',String(sound));$('sound').textContent=sound?'Sound on':'Sound off';
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden){video.pause();cycling=false;syncCycle();}});
 select('programming');
})();
