(()=>{
'use strict';
const {titles,get,adjacent,countdown}=window.LityfiedShorts||{};
if(!titles||!window.CinemaPlayer)return;
const $=x=>document.getElementById(x),video=$('film'),player=new window.CinemaPlayer(video),list=$('film-list'),status=$('status'),quality=$('quality'),auto=$('auto-next');
let current=get(new URLSearchParams(location.search).get('film')),loaded=false,soundWanted=false,selectedCaptions='off',deadline=0,timer=0,watchdog=0,loadNumber=0,failed=false,qualityTimer=0,qualityKey="",nativeChoice='auto';
const finished=new Set();
const tell=value=>status.textContent=value;
const format=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
function cancelNext(){clearInterval(timer);deadline=0;$('next-card').hidden=true;}
function clearWatchdog(){clearTimeout(watchdog);}
function showQuality(){
 const engine=loaded?player.engine:null,levels=engine?.levels||[],old=quality.value,mode=loaded?player.mode:'mp4';
 const autoMode=engine?engine.autoLevelEnabled:mode==='native-hls'&&nativeChoice==='auto';
 const actual=loaded&&video.videoHeight>0?video.videoHeight+'p'+(mode==='mp4'?' · original MP4':autoMode?' · Auto adaptive':' · selected rendition'):'Quality shown after playback begins.';
 if($('quality-readout').textContent!==actual)$('quality-readout').textContent=actual;
 const key=mode+':'+levels.map(l=>l.height).join(',')+':'+current.id;if(key===qualityKey)return;qualityKey=key;
 const items=[new Option('Auto','auto')];
 for(const [i,level] of levels.entries())if(Number.isInteger(level.height))items.push(new Option(level.height+'p'+(level.height<=360?' · data saver':''),String(i)));
 if(mode==='native-hls'){items[0].textContent='Auto · device';if(current.variants)for(const height of Object.keys(current.variants))items.push(new Option(height+'p · data saver','native-'+height));}
 else if(!levels.length)items[0].textContent='Original / Auto';
 quality.replaceChildren(...items);
 const chosen=mode==='native-hls'?nativeChoice:old;quality.value=items.some(item=>item.value===chosen)?chosen:'auto';
 quality.disabled=items.length===1;
}
function setTracks(){
 for(const track of video.querySelectorAll('track'))track.remove();
 for(const [lang,label] of [['en','English'],['es','Español']]){
  const track=document.createElement('track');track.kind='captions';track.srclang=lang;track.label=label;track.src=current[lang];video.append(track);
  track.track.mode=selectedCaptions===lang?'showing':'disabled';
 }
}
function renderList(){
 list.replaceChildren(...titles.map(title=>{
  const li=document.createElement('li'),button=document.createElement('button'),img=document.createElement('img'),text=document.createElement('span'),strong=document.createElement('strong'),meta=document.createElement('small');
  button.type='button';button.setAttribute('aria-current',String(current.id===title.id));
  img.src=title.poster;img.alt='';img.loading='lazy';
  strong.textContent=title.title;meta.textContent=title.kind+' · '+format(title.duration)+(finished.has(title.id)?' · Watched':'');
  text.append(strong,meta);button.append(img,text);button.addEventListener('click',()=>select(title,true));li.append(button);return li;
 }));
}
function render(){
 $('film-title').textContent=current.title;$('kind').textContent=current.kind+' · '+format(current.duration);
 $('synopsis').textContent=current.synopsis;$('original').href=current.page;
 $('prev').disabled=!adjacent(current.id,-1);$('next').disabled=!adjacent(current.id,1);
 video.poster=current.poster;video.setAttribute('aria-label',current.title);
 $('start').hidden=loaded&&!failed;$('start').textContent=failed?'Retry film':'▶ Play film';
 $('sound').textContent=video.muted?'Tap for sound':'Mute sound';$('sound').setAttribute('aria-pressed',String(!video.muted));
 renderList();
}
function clean(){clearWatchdog();clearInterval(qualityTimer);++loadNumber;++player.sequence;player.stopEngine();video.pause();video.removeAttribute('src');for(const track of video.querySelectorAll('track'))track.remove();video.load();loaded=false;failed=false;qualityKey='';showQuality();}
function select(title,play){
 cancelNext();clean();current=title;nativeChoice='auto';const url=new URL(location.href);url.searchParams.set('film',title.id);history.replaceState(null,'',url);
 tell('Play when ready. No sign-in required.');render();if(play)start();
}
function fail(version){if(version!==loadNumber||!loaded||failed)return;failed=true;clearWatchdog();clearInterval(qualityTimer);++player.sequence;player.stopEngine();video.pause();tell('This source is not playing. Retry or open the original film page.');render();}
function arm(){
 clearWatchdog();const version=loadNumber;
 watchdog=setTimeout(()=>{
  if(!loaded||failed||video.ended||video.readyState>=3)return;
  if(player.mode!=='mp4'){player.fallback(player.sequence);arm();tell('Trying the original MP4…');}
  else fail(version);
 },8000);
}
function start(){
 cancelNext();if(loaded&&!failed){video.play()?.catch(()=>tell('Press play on the video controls.'));return;}
 clean();loaded=true;failed=false;video.muted=!soundWanted;
 setTracks();render();tell('Loading '+current.title+'…');
 player.load({mp4:current.mp4,manifest:current.manifest,autoplay:true,preferJs:true});
 arm();qualityTimer=setInterval(showQuality,1000);showQuality();
}
function advance(title){
 if(!title){cancelNext();return;}select(title,true);
}
video.addEventListener('playing',()=>{clearWatchdog();failed=false;tell('Playing '+current.title+'.');render();showQuality();});
video.addEventListener('waiting',()=>{if(loaded&&!video.paused){tell('Buffering…');arm();}});
video.addEventListener('stalled',()=>{if(loaded&&!video.paused)arm();});
video.addEventListener('error',()=>{if(loaded&&player.mode==='mp4'&&video.error)fail(loadNumber);});
video.addEventListener('volumechange',()=>{soundWanted=!video.muted;$('sound').textContent=video.muted?'Tap for sound':'Mute sound';$('sound').setAttribute('aria-pressed',String(!video.muted));});
video.addEventListener('loadedmetadata',showQuality);
video.addEventListener('resize',showQuality);
video.textTracks.addEventListener('change',()=>{const t=Array.from(video.textTracks).find(x=>x.mode==='showing');if(t){selectedCaptions=t.language;$('captions').value=t.language;}else if(loaded&&video.textTracks.length===2&&video.readyState>=1){selectedCaptions='off';$('captions').value='off';}});
video.addEventListener('ended',()=>{
 if(!loaded||failed)return;clearWatchdog();finished.add(current.id);render();const next=adjacent(current.id,1);tell('Finished '+current.title+'.');
 if(!next||!auto.checked||document.hidden)return;
 deadline=performance.now()+3000;$('next-card').hidden=false;
 const update=()=>{if(!auto.checked||document.hidden){cancelNext();return;}const seconds=countdown(deadline,performance.now());$('next-copy').textContent='Up next: '+next.title+' · '+seconds+'s';if(seconds===0){cancelNext();advance(next);}};
 update();timer=setInterval(update,200);
});
$('start').addEventListener('click',start);
$('sound').addEventListener('click',()=>{video.muted=!video.muted;soundWanted=!video.muted;});
$('captions').addEventListener('change',()=>{selectedCaptions=$('captions').value;for(const t of video.textTracks)t.mode=t.language===selectedCaptions?'showing':'disabled';});
quality.addEventListener('change',()=>{
 if(player.engine){player.engine.currentLevel=quality.value==='auto'?-1:Number(quality.value);return;}
 if(player.mode==='native-hls'&&current.variants){
  const choice=quality.value,variant=choice==='auto'?current.manifest:current.variants[choice.replace('native-','')];
  if(!variant)return;nativeChoice=choice;const position=video.currentTime,play=!video.paused;
  player.load({mp4:current.mp4,manifest:variant,autoplay:play,resumeAt:position});arm();
 }
});
$('prev').addEventListener('click',()=>advance(adjacent(current.id,-1)));
$('next').addEventListener('click',()=>advance(adjacent(current.id,1)));
$('cancel-next').addEventListener('click',cancelNext);
$('next-now').addEventListener('click',()=>advance(adjacent(current.id,1)));
auto.addEventListener('change',()=>{if(!auto.checked)cancelNext();});
$('copy-link').addEventListener('click',async()=>{const url=new URL('/watch/shorts',location.origin);url.searchParams.set('film',current.id);try{await navigator.clipboard.writeText(url.href);tell('Film link copied.');}catch{tell('Copy the current address from the browser.');}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelNext();});
window.addEventListener('pagehide',()=>{cancelNext();clean();});
render();showQuality();
})();
