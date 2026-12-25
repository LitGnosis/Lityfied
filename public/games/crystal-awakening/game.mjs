import {SIZE,COLORS,CAMPAIGN,startLevel,goalProgress,move,chooseMove} from './engine.mjs';
import {SAVE_KEY,STATS_KEY,METRICS,checkpoint,restore,normalizeSave,normalizeStats,bumpStats,markDailyClear,dailyProgress} from './save.mjs';
const $=id=>document.getElementById(id);
const el=(tag,attrs={})=>Object.assign(document.createElement(tag),attrs);
const symbols=['◆','✶','●','▲','♢','✦'];
const localRead=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
const localWrite=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
let state,selected=null,focus=0,hinted=[],flashes=[],drag=null,ignoreClick=0;
let sound=false,music=false,audio=null,ambientTimer=null,ambientBeat=0,paused=false,drops=[];
const ambientNodes=new Set(), runtime=globalThis.LityfiedArcadeRuntime, effects=runtime.noiseEffects(), visualClock=runtime.fixedStepper(), reduced=matchMedia('(prefers-reduced-motion: reduce)');
let visualFrame=0,visualElapsed=0,visualDuration=0,visitBest=0;
const comboBadge=$('combo-feedback'),comboVisit=$('combo-visit'),comboScore=$('combo-score');
function stopVisual(){if(visualFrame)cancelAnimationFrame(visualFrame);visualFrame=0;visualClock.reset();visualElapsed=0;comboBadge.hidden=true;for(const b of document.querySelectorAll('.tile:is(.flash,.fall)'))b.classList.remove('flash','fall');}
function visualTick(now){visualClock.advance(now,dt=>{visualElapsed+=dt;return visualElapsed<visualDuration;});if(visualElapsed>=visualDuration){stopVisual();return;}visualFrame=requestAnimationFrame(visualTick);}
function feedback(kind,text,score=0,chain=0){
 stopVisual();if(chain>visitBest)visitBest=chain;comboVisit.textContent='Best cascade this visit: '+(visitBest?visitBest+'×':'—');comboScore.textContent='Radiance +'+score;
 comboBadge.dataset.kind=kind;comboBadge.textContent=text;comboBadge.hidden=false;visualDuration=kind==='cascade'?1.45:kind==='match'?1.0:.75;visualClock.reset();visualFrame=requestAnimationFrame(visualTick);
}
function resetFeedback(){stopVisual();visitBest=0;comboVisit.textContent='Best cascade this visit: —';comboScore.textContent='Radiance +0';}
function fx(kind,chain=1){if(sound)effects.play(audio,kind,chain)}
const msPerDay=86400000, epoch=Date.UTC(2026,11,20);
const dailyDay=(now=Date.now())=>Math.floor((now-epoch)/msPerDay);
const gateForDay=day=>((day%CAMPAIGN.length)+CAMPAIGN.length)%CAMPAIGN.length+1;
const dailyID=()=>gateForDay(dailyDay());
let save=normalizeSave(localRead(SAVE_KEY),dailyDay(),dailyID()), mode=save.activeMode, activeDailyDay=dailyDay();
let stats=normalizeStats(localRead(STATS_KEY));
const utcDate=()=>new Date().toISOString().slice(0,10);
const shareParams=new URL(location.href).searchParams;
const requested=shareParams.getAll('daily');
let shared=false, sharedDay=null, previousMode=null, initialInvite=requested.length>0;
function validInvite(){return requested.length===1&&requested[0]===utcDate();}
function inviteNotice(){
 $('play-shared').hidden=!validInvite()||shared;
 if(requested.length&&!shared)$('share-note').textContent=validInvite()?'Today’s shared gate is available. Play a fresh board without changing saved progress.':'This daily challenge link is invalid or no longer current. Get a new link for today.';
}
function setSharedUI(active){
 $('return-shared').hidden=!active;
 const statsControls=['stats-enabled','clear-stats','reset-progress'];
 for(const control of statsControls)$(control).disabled=active;
 inviteNotice();
}
$('share-daily').addEventListener('click',async()=>{
 const url=new URL(location.pathname,location.origin);url.searchParams.set('daily',utcDate());
 $('share-url').value=url.href;$('share-url-label').hidden=false;
 try{await navigator.clipboard.writeText(url.href);$('share-note').textContent='Daily challenge link copied. Valid until midnight UTC.';}
 catch{$('share-url').focus();$('share-url').select();$('share-note').textContent='Copy the link shown below. Valid until midnight UTC.';}
});
$('play-shared').addEventListener('click',()=>{
 const now=Date.now();
 if(requested.length!==1||requested[0]!==new Date(now).toISOString().slice(0,10)){inviteNotice();return;}
 previousMode=mode;
 shared=true;sharedDay=dailyDay(now);mode='daily';
 setSharedUI(true);updateModeUI();begin(gateForDay(sharedDay),true);
});
function leaveShared(nextMode=previousMode){
 if(!shared)return;
 shared=false;sharedDay=null;mode=nextMode;
 setSharedUI(false);updateModeUI();initialInvite=true;resumeMode();initialInvite=false;
}
$('return-shared').addEventListener('click',()=>leaveShared());

function showStats(){
 for(const key of METRICS) $('metric-'+key).textContent=stats.enabled?String(stats[key]):'—';
 $('stats-enabled').checked=stats.enabled;
}
function record(key){
 if(initialInvite||shared||!stats.enabled)return;
 bumpStats(stats,key);
 const ok=localWrite(STATS_KEY,stats);
 $('stats-note').textContent=ok?'Private totals on this browser only; never sent to Lityfied.':'Storage unavailable. These totals last only for this open page.';
 showStats();
}
function drawDailyProgress(){
 const day=dailyDay(),p=dailyProgress(save.dailyCleared,day);
 $('daily-clear').textContent=p.today?'Today’s Daily gate is cleared!':'Clear today’s Daily gate to earn a mark.';
 $('daily-streak').textContent='Current streak: '+p.streak+' '+(p.streak===1?'day':'days')+(p.streak===30?' (30-day history limit)':'');
 const list=$('daily-history');list.replaceChildren();
 for(const x of p.week){
  const date=new Date(epoch+x.day*msPerDay).toISOString().slice(0,10),entry=el('li'),mark=el('strong',{textContent:x.cleared?'✓':'·'});
  entry.dataset.cleared=String(x.cleared);
  entry.setAttribute('aria-label',date+(x.cleared?' · cleared':' · not cleared'));
  if(x.day===day)entry.setAttribute('aria-current','date');
  mark.setAttribute('aria-hidden','true');entry.append(mark,document.createTextNode(date.slice(8)));list.append(entry);
 }
}
function persist(){
 if(initialInvite){$('save-status').textContent='Saved games are kept unchanged until you choose to play.';return;}
 if(shared){$('save-status').textContent='Shared challenge · saved games and play totals stay unchanged';return;}
 save.activeMode=mode;save.checkpoints[mode]=checkpoint(state,paused,mode==='daily'?activeDailyDay:null);
 const ok=localWrite(SAVE_KEY,save);
 $('save-status').textContent=ok?'Saved on this browser · resume any mode later':'Storage unavailable · progress cannot survive a reload';
}
function updateModeUI(){
 for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
}

const board=$('board'), buttons=[], map=$('map'), dlg=$('summary');
// A synthetic click from a completed swipe/tap must not activate the result
// modal that can appear during pointerup. A genuinely new pointerdown resets it.
document.addEventListener('pointerdown',()=>{ignoreClick=0;},true);
document.addEventListener('click',e=>{
 if(e.detail&&performance.now()<ignoreClick){e.preventDefault();e.stopImmediatePropagation();ignoreClick=0;}
},true);
function chirp(kind,chain=1){fx(kind==='win'?'complete':kind==='tap'?'tap':kind==='invalid'?'invalid':chain>1?'cascade':'crystal',chain)}
async function audioAccess(){
 const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
 if(!AC)throw Error('unsupported');
 if(!audio)audio=new AC();
 await audio.resume();
}
function ambientStop(){
 if(ambientTimer!==null){window.clearInterval(ambientTimer);ambientTimer=null;}
 for(const node of ambientNodes) {try{node.stop();}catch{}}
 ambientNodes.clear();
}
function ambientTone(){
 if(!audio||!music||paused||document.hidden)return;
 // Original six-note study melody, not a stream or sample.
 const melody=[130.81,164.81,196,220,196,164.81];
 const n=melody[ambientBeat++%melody.length],now=audio.currentTime;
 const osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=n;
 gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.035,now+.16);
 gain.gain.exponentialRampToValueAtTime(.0001,now+1.13);
 osc.connect(gain);gain.connect(audio.destination);ambientNodes.add(osc);
 osc.onended=()=>ambientNodes.delete(osc);
 osc.start(now);osc.stop(now+1.16);
}
function ambientSync(){
 ambientStop();
 if(music&&!paused&&!document.hidden){ambientTone();ambientTimer=window.setInterval(ambientTone,1200);}
}
document.addEventListener('visibilitychange',()=>{ambientSync();if(document.hidden){effects.stop();stopVisual();drag=null;}else drawDailyProgress();});
$('mute').addEventListener('click',async()=>{
 if(sound){sound=false;effects.stop();}else{
  try {await audioAccess();sound=true;chirp('tap');}
  catch{note('Sound is unavailable on this browser. You can still play.');}
 }
 $('mute').textContent=sound?'Sound on':'Sound off';
 $('mute').setAttribute('aria-pressed',String(sound));
});
$('music').addEventListener('click',async()=>{
 if(music){music=false;}else{
  try {await audioAccess();music=true;}
  catch{note('Music is unavailable on this browser. You can still play.');}
 }
 ambientSync();
 $('music').textContent=music?'Music on':'Music off';
 $('music').setAttribute('aria-pressed',String(music));
});
$('full').addEventListener('click',async()=>{
 try{
  if(document.fullscreenElement){await document.exitFullscreen();}
  else if(document.fullscreenEnabled){await document.documentElement.requestFullscreen();}
  else {note('Full screen is not available in this browser.');}
 }catch{note('Full screen is not available in this browser.');}
});
document.addEventListener('fullscreenchange',()=>{
 const active=!!document.fullscreenElement;
 $('full').textContent=active?'Exit full screen':'Full screen';
 $('full').setAttribute('aria-pressed',String(active));
});
function note(s){$('status').textContent=s;}
function unlockMaximum(){return Math.min(CAMPAIGN.length,save.completed.length+1);}
function canOpen(id){return shared?id===gateForDay(sharedDay):mode==='daily'?id===dailyID():mode==='relaxed'||id<=unlockMaximum();}
function pause(set=!paused){
 if(state.status!=='playing')return;
 paused=set;drag=null;if(paused){stopVisual();effects.stop();}
 $('pause').textContent=paused?'Resume':'Pause';$('pause').setAttribute('aria-pressed',String(paused));
 $('pause-cover').hidden=!paused;
 board.classList.toggle('paused',paused);ambientSync();
 draw();persist();note(paused?'Paused. Resume to continue.':'Resumed. Choose your next swap.');
}
function setFocus(i,apply=false){
 i=Math.max(0,Math.min(SIZE*SIZE-1,i));
 if(buttons[focus])buttons[focus].tabIndex=-1;
 focus=i;buttons[i].tabIndex=0;
 if(apply)buttons[i].focus({preventScroll:true});
}
function buildMap(){
 map.replaceChildren();
 for(const l of CAMPAIGN){
  const m=el('button',{type:'button',textContent:String(l.id),disabled:!canOpen(l.id)});
  m.setAttribute('aria-label','Gate '+l.id+': '+l.name+(save.completed.includes(l.id)?', cleared':m.disabled?', locked':''));
  if(save.completed.includes(l.id))m.className='done';
  if(l.id===state.level.id)m.setAttribute('aria-current','step');
  m.addEventListener('click',()=>{if(l.id===state.level.id)return;if(state.status==='playing'&&state.steps>0&&!confirm('Switch gates? The current gate’s unfinished board will be replaced. Cleared gates stay unlocked.'))return;begin(l.id,true);});
  map.append(m);
 }
 $('map-note').textContent=shared?'Only the shared gate is active in this session.':mode==='daily'?'Only today’s gate is active in this mode.':mode==='relaxed'?'Practice any gate. Challenge progress stays separate.':save.completed.length+' / '+CAMPAIGN.length+' gates cleared · win to unlock the next gate.';
}
function draw(animate=false){
 $('chapter').textContent='Gate '+String(state.level.id).padStart(2,'0')+' / '+CAMPAIGN.length;
 $('level-name').textContent=state.level.name;
 $('moves').textContent=state.unlimited?'∞':String(state.moves);
 $('goals').replaceChildren();
 for(const g of goalProgress(state)){
  const row=el('div',{className:'goal'}), label=el('span',{textContent:g.label});
  const v=el('span',{className:'count',textContent:Math.min(g.value,g.target)+' / '+g.target});
  const p=el('progress',{max:g.target,value:Math.min(g.value,g.target)});
  p.setAttribute('aria-label',g.label+' goal');row.append(label,v,p);$('goals').append(row);
 }
 for(let i=0;i<buttons.length;i++){
  const bt=buttons[i], tile=state.board[i],shadow=state.shadows.includes(i);
  const cls=['tile',shadow?'shadow':'',hinted.includes(i)?'suggest':'',tile.power?'power':'',animate&&drops[i]?'fall':animate&&flashes.includes(i)?'flash':''].filter(Boolean).join(' ');
  if(bt.className!==cls)bt.className=cls;
  bt.style.setProperty('--drop',(-55*(drops[i]||0))+'%');
  bt.setAttribute('aria-disabled',String(paused||state.status!=='playing'));
  const power=tile.power===1?'row prism':tile.power===2?'burst prism':'';
  bt.setAttribute('aria-label',COLORS[tile.color]+(power?', '+power:'')+(shadow?', shadow seal':'')+', row '+(Math.floor(i/SIZE)+1)+', column '+(i%SIZE+1));
  bt.setAttribute('aria-pressed',String(selected===i));
  bt.firstElementChild.className='gem g'+tile.color;
  bt.firstElementChild.textContent=symbols[tile.color];
  bt.lastElementChild.hidden=!power;
  bt.lastElementChild.textContent=tile.power===1?'↔':tile.power===2?'✹':'';
 }
 $('hint').disabled=paused||state.status!=='playing';
 $('pause').disabled=state.status!=='playing';
}
function begin(id,apply=false,resume=false){
 if(!canOpen(id))return;
 if(dlg.open)dlg.close();
 activeDailyDay=shared?sharedDay:dailyDay();
 const restored=resume?restore(save.checkpoints[mode],mode,save.completed,activeDailyDay,dailyID()):null;
 state=restored?restored.state:startLevel(id);
 if(mode==='relaxed')state.unlimited=true;
 paused=restored?.paused??false;
 if(!restored)record('starts');
 ambientSync();board.classList.toggle('paused',paused);$('pause-cover').hidden=!paused;$('pause').textContent=paused?'Resume':'Pause';$('pause').setAttribute('aria-pressed',String(paused));
 selected=null;hinted=[];flashes=[];drops=[];drag=null;resetFeedback();
 $('mode-info').textContent=shared?'Fresh shared gate '+id+' · '+requested[0]+' UTC. Unsaved; no rankings or rewards.':mode==='challenge'?'Win and unlock the next gate across the 30-stage campaign.':mode==='relaxed'?'Practice any gate with unlimited moves. No Challenge progress is changed.':'Daily gate '+id+' · '+new Date().toISOString().slice(0,10)+' UTC. Changes at midnight UTC. No Challenge progress is changed.';
 draw();buildMap();setFocus(Math.floor(SIZE*SIZE/2),apply);drawDailyProgress();persist();
 if(restored&&state.status!=='playing'){showResult();return;}
 note(restored?(paused?'Saved game restored. Resume when ready.':'Saved game restored. Choose your next swap.'):(id===1?'Match three to awaken the first light.':'Gate '+id+' ready. Match crystals to reach every goal.'));
}
function end(){
 const win=state.status==='won';
 if(win&&mode==='challenge'&&!save.completed.includes(state.level.id)){
  save.completed.push(state.level.id);save.completed.sort((a,b)=>a-b);
 }
 if(win&&!shared&&!initialInvite&&mode==='daily'){save.dailyCleared=markDailyClear(save.dailyCleared,activeDailyDay,dailyDay());drawDailyProgress();}
 if(win)record('wins');
 persist();buildMap();chirp(win?'win':'tap');showResult();
}
function showResult(){
 const win=state.status==='won';
 $('result-kicker').textContent=win?'Gate cleared':'No moves left';
 $('result-title').textContent=state.level.name;
 $('result-note').textContent=win?(state.unlimited?'All goals reached.':'All goals reached with '+state.moves+' moves left.'): 'Try the same gate again. Your previous gates are still unlocked.';
 $('next').textContent=win?(shared?'Play shared gate again':mode==='daily'?'Play today again':state.level.id===CAMPAIGN.length?'Play the final gate again':'Next gate'):'Try again';
 dlg.showModal();
}
function attempt(a,b){
 if(!shared&&mode==='daily'&&activeDailyDay!==dailyDay()){begin(dailyID(),true);note('A new UTC day has begun. Today’s gate is ready.');return;}
 if(state.status!=='playing'||paused)return;
 const prior=state.stats.score,r=move(state,a,b);
 selected=null;hinted=[];flashes=[];drops=[];
 if(!r.valid){draw();feedback('invalid','No match · move kept');chirp('invalid');note("That swap doesn't make a match. No move used.");return;}
 state=r.state;flashes=r.cleared;drops=r.drops;record('moves');
 const earned=state.stats.score-prior,chainText=r.chain>1?r.chain+'× CASCADE':'MATCH';
 feedback(r.chain>1?'cascade':'match',chainText+' · +'+earned+' radiance',earned,r.chain);
 // Restart the actual fall/pulse on consecutive moves without delaying input.
 if(!reduced.matches){void board.offsetWidth;draw(true);}else draw(false);
 chirp('match',r.chain);
 if(state.status!=='playing'){note(state.status==='won'?'Gate cleared.':'No moves left.');end();}
 else {persist();note(r.shuffled?'No swaps remained, so the crystals reshuffled.':chainText+' · +'+earned+' radiance. '+(state.unlimited?'Keep going.':state.moves+' moves left.'));}
}
function select(i){
 if(state.status!=='playing'||paused)return;
 const old=selected;
 if(old===i){selected=null;hinted=[];draw();note('Selection cleared.');return;}
 if(old!==null&&Math.abs(Math.floor(old/SIZE)-Math.floor(i/SIZE))+Math.abs(old%SIZE-i%SIZE)===1){attempt(old,i);return;}
 selected=i;hinted=[];draw();chirp('tap');note(COLORS[state.board[i].color]+' selected. Choose a neighbor.');
}
for(let i=0;i<SIZE*SIZE;i++){
 const b=el('button',{type:'button',className:'tile',tabIndex:-1});
 b.dataset.pos=String(i);
 for(const name of ['gem','power-tag']){
  const content=el('span',{className:name});content.setAttribute('aria-hidden','true');b.append(content);
 }
 b.addEventListener('focus',()=>setFocus(i));
 b.addEventListener('click',e=>{if(e.detail&&performance.now()<ignoreClick)return;setFocus(i);select(i);});
 buttons.push(b);board.append(b);
}
function neighbor(i,dx,dy){
 const y=Math.floor(i/SIZE)+dy,x=i%SIZE+dx;
 return x<0||x>=SIZE||y<0||y>=SIZE?null:y*SIZE+x;
}
const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
board.addEventListener('keydown',e=>{
 if(e.key==='Escape'){selected=null;hinted=[];draw();note('Selection cleared.');return;}
 if(!(e.key in arrows))return;
 const dx=arrows[e.key][0],dy=arrows[e.key][1],d=neighbor(focus,dx,dy);
 e.preventDefault();
 if(d===null)return;
 const origin=focus;setFocus(d,true);
 if(e.shiftKey)attempt(origin,d);
});
board.addEventListener('pointerdown',e=>{
 const b=e.target.closest('[data-pos]');
 if(paused||!b||!e.isPrimary||e.button!==0)return;
 drag={id:e.pointerId,i:Number(b.dataset.pos),x:e.clientX,y:e.clientY};
 if(e.pointerType==='touch'||e.pointerType==='pen')try{board.setPointerCapture(e.pointerId);}catch{}
});
board.addEventListener('pointercancel',()=>{drag=null;});
board.addEventListener('lostpointercapture',()=>{drag=null;});
board.addEventListener('pointerup',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 const last=drag;drag=null;
 const dx=e.clientX-last.x,dy=e.clientY-last.y;
 const threshold=Math.max(12,Math.min(24,board.clientWidth/SIZE*.32));
 if(Math.max(Math.abs(dx),Math.abs(dy))<threshold){
  // Primary touch or pen taps should not depend on the compatibility click.
  if(e.pointerType==='touch'||e.pointerType==='pen'){
   ignoreClick=performance.now()+450;setFocus(last.i);select(last.i);
  }
  return;
 }
 const target=Math.abs(dx)>Math.abs(dy)?neighbor(last.i,Math.sign(dx),0):neighbor(last.i,0,Math.sign(dy));
 ignoreClick=performance.now()+450;
 if(target===null)return;
 setFocus(target,e.pointerType==='mouse');attempt(last.i,target);
});
// Chromium can omit a compatibility click on a legitimate touch immediately
// after a board swipe. Activate a stationary touch/pen press directly and
// consume only its ensuing compatibility click; other UI input stays native.
const pauseButton=$('pause');
let pausePress=null,pauseHandledUntil=0;
pauseButton.addEventListener('pointerdown',e=>{
 pauseHandledUntil=0;
 if(e.isPrimary&&e.button===0&&(e.pointerType==='touch'||e.pointerType==='pen'))
  pausePress={id:e.pointerId,x:e.clientX,y:e.clientY};
});
pauseButton.addEventListener('pointercancel',()=>{pausePress=null;});
pauseButton.addEventListener('pointerup',e=>{
 const press=pausePress;pausePress=null;
 if(!press||press.id!==e.pointerId||pauseButton.disabled||Math.hypot(e.clientX-press.x,e.clientY-press.y)>12)return;
 const r=pauseButton.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;
 pauseHandledUntil=performance.now()+450;pause();
});
pauseButton.addEventListener('click',e=>{
 if(e.detail&&performance.now()<pauseHandledUntil){pauseHandledUntil=0;return;}
 pause();
});
for(const button of document.querySelectorAll('[data-mode]'))button.addEventListener('click',()=>{
 if(shared){leaveShared(button.dataset.mode);return;}
 if(button.dataset.mode===mode)return;
 persist();mode=button.dataset.mode;updateModeUI();
 resumeMode();
});
$('hint').addEventListener('click',()=>{
 const pair=chooseMove(state);if(!pair)return;record('hints');
 selected=null;hinted=pair;draw();
 const location=i=>'row '+(Math.floor(i/SIZE)+1)+', column '+(i%SIZE+1);
 note('Hint: swap '+location(pair[0])+' with '+location(pair[1])+'.');
});
$('restart').addEventListener('click',()=>{if(state.status==='playing'&&state.steps>0&&!confirm('Restart this gate? Your current board will be replaced. Cleared gates stay unlocked.'))return;begin(shared?state.level.id:mode==='daily'?dailyID():state.level.id,true);});
$('next').addEventListener('click',()=>{
 const advance=mode!=='daily'&&state.status==='won'&&state.level.id<CAMPAIGN.length;
 begin(shared?state.level.id:mode==='daily'?dailyID():state.level.id+(advance?1:0),true);
});
$('review').addEventListener('click',()=>{dlg.close();setFocus(focus,true);});
function resumeMode(){
 const valid=restore(save.checkpoints[mode],mode,save.completed,dailyDay(),dailyID());
 begin(valid?valid.state.level.id:mode==='daily'?dailyID():mode==='relaxed'?1:unlockMaximum(),false,!!valid);
}
$('stats-enabled').addEventListener('change',()=>{
 stats=normalizeStats({enabled:$('stats-enabled').checked});const ok=localWrite(STATS_KEY,stats);showStats();
 $('stats-note').textContent=!ok?'This storage change lasts only for this page; browser storage could not be updated.':stats.enabled?'Private totals are enabled.':'Local play totals are off and previous totals have been cleared.';
});
$('clear-stats').addEventListener('click',()=>{
 stats=normalizeStats({enabled:stats.enabled});const ok=localWrite(STATS_KEY,stats);showStats();$('stats-note').textContent=ok?'Local play totals cleared.':'Totals cleared for this page only; browser storage could not be updated.';
});
$('reset-progress').addEventListener('click',()=>{
 if(!confirm('Erase all saved Crystal Awakening gates, daily history and boards on this browser? This cannot be undone.'))return;
 save=normalizeSave(null,dailyDay(),dailyID());mode='challenge';updateModeUI();begin(1,true);
});
showStats();inviteNotice();if(stats.enabled)record('opens');else $('stats-note').textContent='Local play totals are off.';updateModeUI();resumeMode();initialInvite=false;
