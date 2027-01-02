(()=>{
'use strict';
const {channels,schedule,upcoming,makeClock,sourceOrder,MAX_RTT}=window.LityfiedLiveGuide||{};
if(!channels||!schedule||!makeClock||!sourceOrder)return;
const synchronizedClock=makeClock(()=>performance.now(),()=>Date.now());
const now=()=>synchronizedClock.read().epochMs;
let syncPending=false,lastAttempt=-Infinity,clockAttempted=false,clockRetryTimer=null;
function clearClockRetry(){if(clockRetryTimer!==null){clearTimeout(clockRetryTimer);clockRetryTimer=null;}}
async function syncClock(urgent=false,retry=false){
 // Returning from a backgrounded tab or network interruption merits a fresh
 // server sample, but never flood the endpoint from repeated browser events.
 if(document.hidden||syncPending||performance.now()-lastAttempt<(urgent?2000:15000))return;clearClockRetry();syncPending=true;lastAttempt=performance.now();const start=lastAttempt;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),MAX_RTT);let accepted=false;
 try{const r=await fetch('/feed/utc-clock',{cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
  if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))return;
  const body=await r.text();if(body.length>128)return;const sample=JSON.parse(body);if((accepted=synchronizedClock.accept(sample?.epochMs,start,performance.now()))){lastSecond=-1;tick();}
 }catch{/* Keep the most recent usable sample, otherwise show the device fallback. */}
 finally{clearTimeout(timer);syncPending=false;if(!clockAttempted){clockAttempted=true;lastSecond=-1;tick();}
  // One bounded visible-only retry after a failed/unsuitable clock sample.
  // Do not alter MAX_RTT accuracy or replace a previously accepted sample.
  if(!accepted&&!retry&&!document.hidden)clockRetryTimer=setTimeout(()=>{clockRetryTimer=null;void syncClock(true,true);},2100);
 }
}
const $=id=>document.getElementById(id),video=$('channel-video'),audio=$('channel-audio'),join=$('join-channel'),status=$('channel-status'),cc=$('channel-captions'),direct=$('channel-direct'),clock=$('utc-clock'),overlay=$('channel-play'),videoStage=$('channel-video-stage');
if(![video,audio,join,status,cc,direct,clock,overlay,videoStage].every(Boolean))return;
const buttons=channels.map(c=>$('channel-'+c.id));
const tvControls=document.body.classList.contains('tv-mode')?window.LityfiedTVControls:null;
let selected=channels.some(c=>c.id===new URLSearchParams(location.search).get('channel'))?new URLSearchParams(location.search).get('channel'):'space';
let active=false,index=-1,token=0,loading=false,ended=false,caption=selected!=='space'?'en':'off',lastSecond=-1,lastCorrection=-Infinity,lastProgressAt=0,lastPlaybackTime=0,buffering=false,hasAdvanced=false,metadataReady=false,sourceAttempt=0,activeSource=null;
const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const localFormatter=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'});
const current=()=>channels.find(c=>c.id===selected);
const media=()=>current().type==='audio'?audio:video;
const tell=s=>{status.textContent=s;};
let visualVerified=false; const visualMusic=window.LityfiedVisualSoundtrack?.mount(video,video.parentElement,()=>active&&visualVerified&&media()===video);
const retention=window.LityfiedLiveRetention?.create({channels,schedule,formatter,tune:id=>selectChannel(id,true)});
function release(m){m.pause();m.removeAttribute('src');m.removeAttribute('crossorigin');for(const t of m.querySelectorAll('track'))t.remove();m.load();}
function stop(message='Channel stopped. Join again to catch the current moment.'){
 token++;active=false;visualVerified=false;visualMusic?.clear();metadataReady=false;activeSource=null;video.controls=false;loading=false;ended=false;buffering=false;index=-1;release(video);release(audio);
 join.textContent='Join channel';join.setAttribute('aria-pressed','false');tell(message);render();
}
function setTracks(p){
 for(const t of video.querySelectorAll('track'))t.remove();
 cc.replaceChildren(new Option('Off','off'));
 for(const [lang,label] of [['en','English'],['es','Español']]){
  if(!p[lang])continue;
  const t=document.createElement('track');t.kind=p.captionKind||'captions';t.srclang=lang;t.label=p.captionLabel||label;t.src=p[lang];video.append(t);cc.append(new Option(label,lang));
  t.track.mode=caption===lang?'showing':'disabled';
 }
 cc.value=Array.from(cc.options).some(o=>o.value===caption)?caption:'off';
 cc.disabled=cc.options.length===1;
}
function seek(m,at){
 if(!metadataReady||m.readyState<1||!Number.isFinite(m.duration))return;
 const target=Math.max(0,at.elapsed/1000),end=Number.isFinite(m.duration)?Math.max(0,m.duration-.08):target;
 try{lastPlaybackTime=Math.min(target,end);lastCorrection=performance.now();m.currentTime=lastPlaybackTime;}catch{/* seek after metadata */}
}
function catchCurrentMoment(m,at,urgent=false){
 if(m.readyState<2||m.seeking||m.paused||Math.abs(m.currentTime-at.elapsed/1000)<=1.5)return;
 if(!urgent&&performance.now()-lastCorrection<2500)return;
 seek(m,at);
}
function tune(at,attempt=0){
 if(!active)return;
 visualVerified=false;visualMusic?.clear();loading=true;ended=false;buffering=false;hasAdvanced=false;metadataReady=false;video.controls=false;lastProgressAt=performance.now();lastPlaybackTime=0;lastCorrection=-Infinity;index=at.index;sourceAttempt=attempt;const version=++token,m=media();
 const options=sourceOrder(at.program,m,navigator);
 activeSource=options[attempt];
 if(!activeSource){stop('This browser has no supported video rendition. Open the official source and credits.');return;}
 // The other player never remains loaded. Do not overlap audio/video.
 if(m===video){release(audio);if(at.program.poster)video.poster=at.program.poster;else video.removeAttribute('poster');setTracks(at.program);if(at.program.external){video.crossOrigin='anonymous';if(at.program.silent===true)video.muted=true;}else video.removeAttribute('crossorigin');}else{release(video);cc.disabled=true;}
 if(m===video&&at.program.silent===true){const trackId=at.program.poster?.split("/").at(-1)?.replace(/\.jpg$/,"");visualMusic?.select(trackId);}
 m.src=activeSource;
 tell((attempt?'Trying alternate video format… ':'Joining ')+at.program.title+'…');
 render();
 // Start within the explicit user gesture to respect iOS autoplay. Seeking
 // happens only after metadata validates. Do not call play a second time here.
 Promise.resolve(m.play()).catch(err=>{if(active&&version===token&&err.name!=='AbortError')tryAlternate('Playback could not start.');});
}
function tryAlternate(message){
 if(!active)return;
 const at=schedule(selected,now()),m=media();
 if(at.index!==index){tune(at);return;}
 if(sourceAttempt+1<sourceOrder(at.program,m,navigator).length){tune(at,sourceAttempt+1);return;}
 stop(message+' Join again or open the official source and credits.');
}
function render(){
 const reading=synchronizedClock.read(),ms=reading.epochMs,at=schedule(selected,ms);
 clock.textContent=formatter.format(ms)+' UTC';$('clock-source').textContent=reading.source==='server'?'Server UTC synchronized':'Device-clock fallback · server synchronization pending or unavailable';
 for(const c of channels){
  const p=schedule(c.id,ms),art=$('art-'+c.id),title=$('now-'+c.id),next=$('next-'+c.id);title.textContent=p.program.title;title.title=p.program.title;next.textContent='Next: '+p.next.title+' · '+localFormatter.format(p.nextAt);next.title=p.next.title+' · '+formatter.format(p.nextAt)+' UTC';if(art&&p.program.poster&&art.getAttribute('src')!==p.program.poster)art.src=p.program.poster;
 }
 $('screen-title').textContent=at.program.title;$('screen-kind').textContent=at.program.silent?'Space Visuals · classical piano soundtrack':at.program.kind;
 $('screen-next').textContent='Next: '+at.next.title+' · '+localFormatter.format(at.nextAt);$('screen-next').title=formatter.format(at.nextAt)+' UTC';
 const seconds=Math.floor(at.elapsed/1000),remaining=Math.ceil(at.remaining/1000);
 $('screen-time').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' into this program · '+remaining+'s until next';
 direct.href=at.program.page||at.program.src;direct.textContent=at.program.external?'Source & credits':at.program.page?'Original title':'Original audio';
 const credit=$('space-credit');credit.hidden=at.program.silent!==true;$('interview-credit').hidden=at.program.silent!==false;
 if(at.program.external)direct.rel='noopener noreferrer';else direct.removeAttribute('rel');
 for(const b of buttons)b.setAttribute('aria-pressed',String(b.id==='channel-'+selected));
 const isAudio=current().type==='audio';videoStage.hidden=isAudio;overlay.hidden=active||isAudio;video.hidden=isAudio;video.controls=active&&metadataReady&&!isAudio;audio.hidden=!isAudio;$('audio-stage').hidden=!isAudio;
 $('caption-wrap').hidden=isAudio||current().silent===true;
 const pip=$('channel-pip');pip.hidden=isAudio||!document.pictureInPictureEnabled||typeof video.requestPictureInPicture!=='function';
 const air=$('channel-airplay');air.hidden=typeof media().webkitShowPlaybackTargetPicker!=='function';
 $('channel-fullscreen').hidden=isAudio||!(typeof video.requestFullscreen==='function'||typeof video.webkitEnterFullscreen==='function');
 if(!active&&!isAudio){if(at.program.poster)video.poster=at.program.poster;else video.removeAttribute('poster');}
 if(!active){cc.disabled=true;}
 const nextFour=$('up-next');
 if(nextFour){
  // Round the start for a stable key despite fractional monotonic clock samples.
  const key=selected+':'+Math.round(at.nextAt);
  if(nextFour.dataset.key!==key){nextFour.dataset.key=key;nextFour.replaceChildren(...upcoming(selected,ms).map(p=>{
   const li=document.createElement('li'),label=document.createElement('span');label.textContent=formatter.format(p.start)+' UTC · '+p.program.title;li.append(label);const remind=retention?.remind(selected,p);if(remind)li.append(remind);return li;
  }));}
 }
 retention?.render(ms,selected,clockAttempted||reading.source==='server');
 const lineup=$('program-lineup');
 if(lineup.dataset.channel!==selected){lineup.dataset.channel=selected;lineup.replaceChildren(...current().programs.map(p=>{const li=document.createElement('li');li.textContent=p.title+' · '+Math.round(p.ms/1000)+'s';return li;}));}
}
function tick(){
 const ts=now(),at=schedule(selected,ts);
 if(Math.floor(ts/1000)!==lastSecond){lastSecond=Math.floor(ts/1000);render();}
 if(!active||document.hidden)return;
 if(index!==at.index){tune(at);return;}
 const m=media();
 // Require genuine media-clock progress; a 'playing' event alone is not
 // proof of frames advancing. Bounded waits also prevent frozen player status.
 const mono=performance.now();
 if(metadataReady&&!m.paused&&!m.seeking&&m.readyState>=2&&m.currentTime>lastPlaybackTime+.05){
  lastPlaybackTime=m.currentTime;lastProgressAt=mono;
  if(metadataReady&&!hasAdvanced){hasAdvanced=true;tell(current().silent?'Playing scheduled Space Visuals · public-domain piano soundtrack.':'Playing scheduled '+(m===audio?'audio':'video')+'.');}
 }
 if(!ended&&mono-lastProgressAt>(metadataReady?45000:25000)){tryAlternate('Video did not advance in time.');return;}
 if(hasAdvanced&&!loading&&!ended&&!buffering)catchCurrentMoment(m,at);
}
function selectChannel(id,playNow=false){
 if(!channels.some(c=>c.id===id))return;
 if(selected!==id){stop('Channel selected. Press Join to start.');selected=id;caption=id!=='space'?'en':'off';render();}
 if(playNow&&!active)join.click();
}
for(const [i,b] of buttons.entries())b.addEventListener('click',()=>{selectChannel(channels[i].id,true);if(matchMedia('(max-width:820px)').matches){videoStage.scrollIntoView({block:'start',behavior:'auto'});join.focus({preventScroll:true});}});
overlay.addEventListener('click',()=>{if(!active)join.click();});
join.addEventListener('click',()=>{if(active){stop();return;}active=true;if(current().silent!==true)video.muted=false;join.textContent='Leave channel';join.setAttribute('aria-pressed','true');tune(schedule(selected,now()));});
for(const m of [video,audio]){
 m.addEventListener('loadedmetadata',()=>{if(!active||m!==media()||m.getAttribute('src')!==activeSource)return;
  const at=schedule(selected,now());if(at.index!==index){tune(at);return;}
  if(m===video&&(!Number.isFinite(m.duration)||m.videoWidth<1280||m.videoHeight<720||m.duration<600||Math.abs(m.duration-at.program.ms/1000)>1)){tryAlternate('The source did not meet the approved HD program metadata.');return;}
  metadataReady=true;visualVerified=m===video&&at.program.silent===true;video.controls=m===video;lastProgressAt=performance.now();seek(m,at);tell('Video loaded. Catching the current scheduled moment…');
 });
 m.addEventListener('seeked',()=>{if(active&&m===media()&&metadataReady){lastPlaybackTime=m.currentTime;lastProgressAt=performance.now();buffering=false;}});
 m.addEventListener('playing',()=>{if(active&&m===media()){loading=false;buffering=false;const at=schedule(selected,now());if(at.index!==index){tune(at);return;}if(!hasAdvanced)tell('Starting the scheduled program…');}});
 m.addEventListener('waiting',()=>{if(active&&m===media()){buffering=true;tell('Buffering the scheduled program…');}});
 m.addEventListener('pause',()=>{if(active&&m===media()&&!loading&&!ended&&!m.ended&&m.paused)stop('Paused. Join again to catch the current moment.');});
 m.addEventListener('ended',()=>{if(active&&m===media()){ended=true;tick();}});
 m.addEventListener('error',()=>{if(active&&m===media()&&m.error&&m.getAttribute('src')===activeSource)tryAlternate('Source video could not load in this browser.');});
}
cc.addEventListener('change',()=>{caption=cc.value;for(const t of video.textTracks)t.mode=t.language===caption?'showing':'disabled';});
video.textTracks.addEventListener('change',()=>{const track=Array.from(video.textTracks).find(t=>t.mode==='showing');if(track){caption=track.language;cc.value=caption;}else if(active&&metadataReady&&!loading&&media()===video&&Array.from(cc.options).some(o=>o.value===caption)){caption='off';cc.value='off';}});
$('channel-pip').addEventListener('click',async()=>{try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else await video.requestPictureInPicture();}catch{tell('Picture-in-picture is not available for this playback.');}});
$('channel-airplay').addEventListener('click',()=>{try{media().webkitShowPlaybackTargetPicker();}catch{tell('AirPlay is not available on this device.');}});
$('channel-fullscreen').addEventListener('click',async()=>{try{if(video.requestFullscreen)await video.requestFullscreen();else video.webkitEnterFullscreen();}catch{tell('Fullscreen is not available on this device.');}});
function regainVisibility(){
 if(document.hidden)return;
 // Exclude time spent suspended from the decode watchdog. Check UTC before
 // correcting playback, even if the current media is still buffering.
 if(active){lastProgressAt=performance.now();lastPlaybackTime=media().currentTime;lastCorrection=-Infinity;}
 tick();syncClock(true);
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  clearClockRetry();
  if(tvControls?.suspend({active,hidden:true,pictureInPicture:document.pictureInPictureElement===video,wireless:video.webkitCurrentPlaybackTargetIsWireless===true}))stop('TV playback stopped while the page was hidden. Press Play to catch the current moment.');
 }else regainVisibility();
});
window.addEventListener('online',regainVisibility);
window.addEventListener('pagehide',()=>{clearClockRetry();active=false;loading=false;visualMusic?.clear();release(video);release(audio);});
window.addEventListener('pageshow',ev=>{if(ev.persisted){stop('Guide restored. Join again to catch the current moment.');regainVisibility();}});
// D-pad / keyboard navigation only among visible explicit controls; preserve native media and form keys.
document.addEventListener('keydown',ev=>{
 if(tvControls){
  const action=tvControls.action(ev,{active,hidden:document.hidden,dialogOpen:Boolean(document.querySelector('dialog[open]')),editing:Boolean(ev.target?.closest?.('input,select,textarea,[contenteditable],[role="textbox"],[role="combobox"]'))});
  if(action){ev.preventDefault();if(action==='stop')stop('Paused by the remote. Press Play to catch the current moment.');else if(action==='join')join.click();return;}
 }
 const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
 if(!keys.includes(ev.key)||!ev.target.matches('[data-remote]'))return;
 const scope=document.querySelector('dialog[open]')||document;
 const all=Array.from(scope.querySelectorAll('[data-remote]')).filter(e=>!e.disabled&&e.getClientRects().length);
 const here=ev.target.getBoundingClientRect(),x=here.left+here.width/2,y=here.top+here.height/2;
 const directional=all.filter(e=>e!==ev.target).map(e=>{const r=e.getBoundingClientRect(),dx=r.left+r.width/2-x,dy=r.top+r.height/2-y;return {e,primary:ev.key==='ArrowRight'?dx:ev.key==='ArrowLeft'?-dx:ev.key==='ArrowDown'?dy:-dy,cross:ev.key==='ArrowLeft'||ev.key==='ArrowRight'?Math.abs(dy):Math.abs(dx)};}).filter(v=>v.primary>5).sort((a,b)=>(a.primary+a.cross*2.5)-(b.primary+b.cross*2.5));
 if(directional[0]){ev.preventDefault();directional[0].e.focus();}
});
window.setInterval(tick,500);window.setInterval(()=>{if(!document.hidden)syncClock();},60000);render();syncClock();
})();
