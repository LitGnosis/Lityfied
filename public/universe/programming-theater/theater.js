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
 video.addEventListener('ended',()=>{
  if(current!=='programming'||!Number.isFinite(video.duration)||video.duration<10)return;
  let viewed=0;for(let i=0;i<video.played.length;i++)viewed+=video.played.end(i)-video.played.start(i);
  if(viewed>=video.duration*.85) window.LityfiedScouter?.record('theater:programming-complete');
 });
 const query=new URLSearchParams(window.location.search);
 const isLantern=query.getAll('story').length===1&&query.get('story')==='lantern';
 const comicStory=isLantern?window.LityfiedCodexLanternComic:{title:'The Signal Beneath the Signal',acts:window.LityfiedTheaterActs};
 if(isLantern){
  $('comic-title').textContent=comicStory.title;
  $('other-comic').textContent='Back to The Signal Beneath the Signal';
  $('other-comic').href='/universe/programming-theater/index.html#painted';
 }
 const engine=window.ArcaneSceneEngine?.mount({
  stage:$('arcane-stage'),art:$('art'),character:$('character-art'),foreground:$('foreground-art'),
  count:$('act-count'),title:$('act-name'),copy:$('act-copy'),comic:$('comic'),status:$('comic-status'),reading:$('comic-treatment'),
  previous:$('previous'),next:$('next'),cycle:$('cycle'),sound:$('sound'),step:$('step-motion'),tilt:$('tilt-motion'),
  transcript:$('comic-transcript'),story:comicStory,reward:!isLantern
 });
 function show(mode){
  const comic=mode==='comic'&&Boolean(engine);
  if(comic)video.pause();
  $('comic').hidden=!comic;$('screen').hidden=comic;
  $('choose-comic').setAttribute('aria-pressed',String(comic));$('choose-screen').setAttribute('aria-pressed',String(!comic));
  engine?.show(comic);
 }
 $('choose-comic').addEventListener('click',()=>show('comic'));$('choose-screen').addEventListener('click',()=>show('screen'));
 if(!engine)$('choose-comic').disabled=true;
 document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause();});
 select('programming');
 if(isLantern||window.location.hash==='#painted')show('comic');
})();
