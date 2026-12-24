(()=>{
'use strict';
const {titles,get,adjacent,countdown,position,readPlace,swipeDelta,PLACE_KEY}=window.LityfiedShorts||{};
if(!titles||!window.CinemaPlayer)return;
const $=x=>document.getElementById(x),video=$('film'),player=new window.CinemaPlayer(video),list=$('film-list'),status=$('status'),quality=$('quality'),auto=$('auto-next');
let current=get(new URLSearchParams(location.search).get('film')),loaded=false,soundWanted=false,selectedCaptions='off',deadline=0,timer=0,watchdog=0,loadNumber=0,failed=false,needsPlay=false,qualityTimer=0,qualityKey="",nativeChoice='auto';
const finished=new Set();
const session=window.createCinemaSession?.(video,{play:()=>start(),pause:()=>video.pause(),previous:()=>advance(adjacent(current.id,-1)),next:()=>advance(adjacent(current.id,1))});
const remember=$('remember-place'),resume=$('resume-place'),clearPlace=$('clear-place'),placeStatus=$('place-status');
let memory={enabled:false,place:null},lastSaved=-1;
try{const stored=JSON.parse(window.localStorage.getItem(PLACE_KEY)||'null');memory=readPlace(stored);if(memory.enabled&&stored.place&&!memory.place)window.localStorage.setItem(PLACE_KEY,JSON.stringify(memory));}catch{/* Storage may be blocked. No default write. */}
function renderPlace(message){
 remember.checked=memory.enabled;resume.hidden=!memory.enabled||!memory.place;clearPlace.hidden=!memory.enabled;
 if(memory.place)resume.textContent='Resume '+get(memory.place.id).title+' at '+format(memory.place.second);
 placeStatus.textContent=message||(memory.enabled?(memory.place?'Saved only in this browser.':'Remembering is on; play a film to save your place.'):'Remembering is off.');
}
function writePlace(){
 try{if(memory.enabled)window.localStorage.setItem(PLACE_KEY,JSON.stringify(memory));else window.localStorage.removeItem(PLACE_KEY);return true;}
 catch{memory={enabled:false,place:null};renderPlace('This browser blocked playback memory. Nothing will be saved.');return false;}
}
function savePlace(force=false){
 if(!memory.enabled||!loaded||failed||video.ended||video.error||video.seeking||video.readyState<1)return;
 const sec=Math.floor(video.currentTime),row=position(current.id,sec,Date.now());
 if(!row)return;
 if(!force&&memory.place?.id===current.id&&Math.abs(lastSaved-sec)<5)return;
 memory.place=row;lastSaved=sec;if(writePlace())renderPlace();
}
function forgetPlace(){
 memory={enabled:false,place:null};lastSaved=-1;
 if(writePlace())renderPlace('Saved place cleared. Remembering is off.');
}
remember.addEventListener('change',()=>{
 if(!remember.checked){forgetPlace();return;}
 memory={enabled:true,place:null};lastSaved=-1;
 if(writePlace()){renderPlace();savePlace(true);}
});
clearPlace.addEventListener('click',forgetPlace);
resume.addEventListener('click',()=>{
 const p=memory.place;if(!memory.enabled||!p)return;
 select(get(p.id),false);start(p.second);
});
video.addEventListener('timeupdate',()=>savePlace());
video.addEventListener('pause',()=>savePlace(true));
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
 $('start').hidden=loaded&&!failed&&!needsPlay;$('start').textContent=failed?'Reload film':needsPlay?'▶ Continue playback':'▶ Play film';
 $('sound').textContent=video.muted?'Tap for sound':'Mute sound';$('sound').setAttribute('aria-pressed',String(!video.muted));
 renderList();
}
function clean(){session?.clear();savePlace(true);clearWatchdog();clearInterval(qualityTimer);++loadNumber;++player.sequence;player.stopEngine();video.pause();video.removeAttribute('src');for(const track of video.querySelectorAll('track'))track.remove();video.load();loaded=false;failed=false;needsPlay=false;qualityKey='';showQuality();}
function select(title,play){
 cancelNext();clean();current=title;nativeChoice='auto';const url=new URL(location.href);url.searchParams.set('film',title.id);history.replaceState(null,'',url);
 tell('Play when ready. No sign-in required.');render();if(play)start();
}
function fail(version){if(version!==loadNumber||!loaded||failed)return;failed=true;session?.clear();clearWatchdog();clearInterval(qualityTimer);++player.sequence;player.stopEngine();video.pause();tell('This source is not playing. Reload this film to retry from a fresh player, or open its original film page.');render();}
function arm(){
 clearWatchdog();const version=loadNumber,position=video.currentTime;
 watchdog=setTimeout(()=>{
  if(version!==loadNumber||!loaded||failed||video.ended)return;
  // Have-enough-data / playing can be reported while media time is frozen.
  if(Math.abs(video.currentTime-position)>.15){arm();return;}
  if(video.paused&&video.readyState>=2&&!video.error){needsPlay=true;tell('Press Continue playback to start the film.');render();return;}
  if(player.mode!=='mp4'){player.fallback(player.sequence);arm();tell('Trying the original MP4…');}
  else fail(version);
 },8000);
}
function start(resumeAt=0){
 cancelNext();if(failed){location.reload();return;}if(loaded){needsPlay=false;render();video.play()?.catch(()=>{needsPlay=true;render();tell('Press Continue playback or use the native controls.');});arm();return;}
 clean();loaded=true;failed=false;video.muted=!soundWanted;
 setTracks();render();tell('Loading '+current.title+'…');
 player.load({mp4:current.mp4,manifest:current.manifest,autoplay:true,preferJs:true,resumeAt:Number.isFinite(resumeAt)?resumeAt:0});
 arm();qualityTimer=setInterval(showQuality,1000);showQuality();
}
function advance(title){
 if(!title){cancelNext();return;}select(title,true);
}
video.addEventListener('playing',()=>{if(failed)return;session?.claim(current.title,Boolean(adjacent(current.id,-1)),Boolean(adjacent(current.id,1)));needsPlay=false;tell('Playing '+current.title+'.');render();showQuality();arm();});
video.addEventListener('waiting',()=>{if(loaded&&!video.paused){tell('Buffering…');arm();}});
video.addEventListener('timeupdate',()=>session?.state());
video.addEventListener('pause',()=>{session?.state();if(video.currentTime>.1&&video.readyState>=2&&!video.seeking)clearWatchdog();});
video.addEventListener('stalled',()=>{if(loaded&&!video.paused)arm();});
video.addEventListener('error',()=>{if(loaded&&player.mode==='mp4'&&video.error)fail(loadNumber);});
video.addEventListener('volumechange',()=>{soundWanted=!video.muted;$('sound').textContent=video.muted?'Tap for sound':'Mute sound';$('sound').setAttribute('aria-pressed',String(!video.muted));});
video.addEventListener('loadedmetadata',showQuality);
video.addEventListener('resize',showQuality);
video.textTracks.addEventListener('change',()=>{const t=Array.from(video.textTracks).find(x=>x.mode==='showing');if(t){selectedCaptions=t.language;$('captions').value=t.language;}else if(loaded&&video.textTracks.length===2&&video.readyState>=1){selectedCaptions='off';$('captions').value='off';}});
video.addEventListener('ended',()=>{
 if(!loaded||failed)return;session?.clear();clearWatchdog();if(memory.enabled&&memory.place?.id===current.id){memory.place=null;lastSaved=-1;if(writePlace())renderPlace('Finished film. Its saved position was removed.');}finished.add(current.id);render();const next=adjacent(current.id,1);tell('Finished '+current.title+'.');
 if(!next||!auto.checked||document.hidden)return;
 deadline=performance.now()+3000;$('next-card').hidden=false;
 const update=()=>{if(!auto.checked||document.hidden){cancelNext();return;}const seconds=countdown(deadline,performance.now());$('next-copy').textContent='Up next: '+next.title+' · '+seconds+'s';if(seconds===0){cancelNext();advance(next);}};
 update();timer=setInterval(update,200);
});
$('start').addEventListener('click',()=>start());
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
const pad=$('swipe-pad');let touch=null;
pad.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||!e.isPrimary)return;touch={id:e.pointerId,x:e.clientX,y:e.clientY};pad.setPointerCapture?.(e.pointerId);});
pad.addEventListener('pointercancel',()=>{touch=null;});
pad.addEventListener('pointerup',e=>{if(!touch||touch.id!==e.pointerId)return;const d=swipeDelta(e.clientX-touch.x,e.clientY-touch.y);touch=null;if(d)advance(adjacent(current.id,d));});
window.addEventListener('pagehide',()=>{cancelNext();clean();});
render();showQuality();renderPlace();
})();
