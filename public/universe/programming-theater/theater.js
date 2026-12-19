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
 const stories=window.LityfiedComicCatalog, section=$('comic');
 let activeStory='original';
 const resolve=()=>{
  const url=new URL(window.location.href),keys=url.searchParams.getAll('story');
  const valid=keys.length===1&&Object.hasOwn(stories,keys[0])?keys[0]:null;
  return {key:valid||'original',mode:valid||url.hash==='#painted'?'comic':'screen'};
 };
 const initial=resolve();
 const engine=window.ArcaneSceneEngine?.mount({
  stage:$('arcane-stage'),art:$('art'),character:$('character-art'),foreground:$('foreground-art'),
  count:$('act-count'),title:$('act-name'),copy:$('act-copy'),comic:section,status:$('comic-status'),reading:$('comic-treatment'),
  previous:$('previous'),next:$('next'),cycle:$('cycle'),sound:$('sound'),step:$('step-motion'),tilt:$('tilt-motion'),
  transcript:$('comic-transcript'),edition:$('comic-edition'),captionBox:$('comic-caption'),captionToggle:$('comic-caption-toggle'),
  voiceToggle:$('comic-voice-toggle'),scoreToggle:$('comic-score-toggle'),mediaStatus:$('comic-media-status'),
  story:stories.original,reward:stories.original.reward
 });
 function setStory(key) {
  const story=stories[key]||stories.original;
  if(activeStory!==key){engine?.setStory(story,story.reward);activeStory=key;}
  $('comic-title').textContent=story.title;
  $('comic-kind').textContent=story.descriptor;
  section.dataset.look=story.look;
  const other=$('other-comic');
  other.textContent=key==='original'?'Read the Codex story: The Lantern Beyond the Gate':'Back to The Signal Beneath the Signal';
  other.href=key==='original'?'?story=lantern#painted':'./index.html#painted';
 }
 function show(mode){
  const comic=mode==='comic'&&Boolean(engine);
  if(comic)video.pause();
  section.hidden=!comic;$('screen').hidden=comic;
  $('choose-comic').setAttribute('aria-pressed',String(comic));$('choose-screen').setAttribute('aria-pressed',String(!comic));
  engine?.show(comic);
 }
 function navigate(key,play=false){
  setStory(key);show('comic');
  section.setAttribute('tabindex','-1');section.focus();
  if(play)engine?.begin();
 }
 $('choose-screen').addEventListener('click',()=>show('screen'));
 $('choose-comic').addEventListener('click',()=>show('comic'));
 if(!engine)$('choose-comic').disabled=true;
 for(const link of document.querySelectorAll('a[data-story-key]')){
  link.addEventListener('click',event=>{
   const key=link.dataset.storyKey;
   if(!engine||!Object.hasOwn(stories,key)||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
   event.preventDefault();history.pushState(null,'',link.href);navigate(key,true);
  });
 }
 window.addEventListener('popstate',()=>{
  const location=resolve();setStory(location.key);show(location.mode);
 });
 const buttons=[...document.querySelectorAll('button[data-filter]')],cards=[...document.querySelectorAll('[data-series]')];
 function filter(kind){
  let count=0;
  for(const card of cards){const shown=kind==='all'||card.dataset.series===kind;card.hidden=!shown;if(shown)count++;}
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.filter===kind));
  $('catalog-count').textContent=count+' illustrated '+(count===1?'screening':'screenings');
  $('catalog-award-note').hidden=kind==='family';
 }
 for(const button of buttons)button.addEventListener('click',()=>filter(button.dataset.filter));
 filter('all');
 document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause();});
 select('programming');setStory(initial.key);show(initial.mode);
})();
