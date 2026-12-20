import {RULES,GATES,cards,pool,starter,lanes,legalDeck,create,availability,setStance,deploy,step} from './engine.mjs';
import {battlefield} from './arena.mjs';
const $=id=>document.getElementById(id), canvas=$('battle'),view=battlefield(canvas);
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),names=Object.keys(starter);
let deck=starter[names[0]].slice(),state=null,selected=null,paused=false,leaving=false,muted=false,raf=0,prev=0,lag=0,uiAt=-1,scoreAt=-1,eventSeen='',ctx,bus;
const cardNodes=new Map, laneNodes=[], deviceDeck='lityfied-crown-solo-deck-v1';
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;};
const button=(content,fn,cls='')=>{const b=el('button',content,cls);b.type='button';b.addEventListener('click',fn);return b;};
const readDeck=()=>{try{const v=JSON.parse(localStorage.getItem(deviceDeck));return legalDeck(v)?v:null;}catch{return null;}};
const typeName={guard:'Heavy defense',line:'Front line',rush:'Fast flanker',range:'Ranged support',siege:'Core siege',heal:'Healing support',pulse:'8 damage to clustered rivals',veil:'Shield allies and add 7 core protection',roots:'Slow enemy advance for 4.5 seconds'};
function desc(c){return c.kind==='unit'?c.hp+' HP · '+c.hit+' damage · '+typeName[c.trait]:typeName[c.trait];}
function audio(){
 if(muted)return;
 try{
  if(!ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;ctx=new A();bus=ctx.createGain();bus.gain.value=.13;bus.connect(ctx.destination);}
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
 }catch{/* Local audio is optional. */}
}
function note(hz,len=.12,amp=.48,shape='sine'){
 if(muted||!ctx||ctx.state!=='running'||paused||leaving)return;
 const now=ctx.currentTime,a=ctx.createOscillator(),g=ctx.createGain();
 a.type=shape;a.frequency.value=hz;g.gain.setValueAtTime(amp,now);g.gain.exponentialRampToValueAtTime(.001,now+len);
 a.connect(g).connect(bus);a.start(now);a.stop(now+len+.015);a.onended=()=>{a.disconnect();g.disconnect();};
}
function rhythm(){
 const beat=Math.floor(state.time/.46);if(beat===scoreAt)return;scoreAt=beat;
 const motif=[0,3,7,10,0,5,7,12,0,3,8,10,2,5,9,12],root=state.gate.type===1?123.47:state.gate.type===2?130.81:110;
 note(root*Math.pow(2,motif[beat%motif.length]/12),.36,.11,'triangle');
 if(beat%4===0)note(root/2,.28,.15);
}
function builder(focus=null){
 const valid=legalDeck(deck);$('start').disabled=!valid;$('save-deck').disabled=!valid;$('load-deck').disabled=!readDeck();
 const count=deck.filter(id=>pool[id].kind==='unit').length;
 $('deck-status').textContent=deck.length+'/6 cards · '+count+' units'+(valid?' · battle ready':' · not yet legal');
 $('pool').replaceChildren(...cards.map(card=>{
  const chosen=deck.includes(card.id);
  const b=button('',()=>{if(chosen)deck=deck.filter(id=>id!==card.id);else if(deck.length<6)deck.push(card.id);builder(card.id);},'card');
  b.dataset.card=card.id;b.setAttribute('aria-pressed',String(chosen));b.disabled=!chosen&&deck.length>=6;
  b.append(el('b',card.name),el('small',card.cost+' energy · '+desc(card)),el('small',chosen?'Selected':'Not selected'));return b;
 }));
 if(focus)$('pool').querySelector('[data-card="'+focus+'"]')?.focus({preventScroll:true});
}
function start(){
 if(!legalDeck(deck))return;
 audio();cancelAnimationFrame(raf);selected=null;paused=false;leaving=false;prev=0;lag=0;uiAt=-1;scoreAt=-1;eventSeen='';
 const rival=starter[names[1+(Math.random()<.5?0:1)]];
 state=create(deck,rival,Math.floor(Math.random()*0x100000000)>>>0);
 $('setup').hidden=true;$('arena').hidden=false;
 if(!view)canvas.setAttribute('aria-hidden','true');
 $('status').textContent=state.last;
 makeControls();update(true);view?.render(state,reduced.matches);
 raf=requestAnimationFrame(loop);
}
function portray(){
 if(!state)return;
 view?.render(state,reduced.matches);
}
function loop(now){
 if(!state||state.finished||paused||leaving)return;
 if(prev)lag+=Math.min(.24,(now-prev)/1000);
 prev=now;
 while(lag>=RULES.tick){step(state,RULES.tick);lag-=RULES.tick;}
 rhythm();portray();
 if(state.finished||state.time-uiAt>=.2){uiAt=state.time;update();}
 if(!state.finished)raf=requestAnimationFrame(loop);
}
function objective(){
 const g=state.gate,owner=g.owner===0?'held by you':g.owner===1?'held by CPU':g.claim===null?'unclaimed':(g.claim===0?'you':'CPU')+' capturing '+Math.min(100,Math.round(g.progress/3*100))+'%';
 return GATES[g.type].name+' · '+lanes[g.lane]+' · '+owner+' · '+GATES[g.type].effect;
}
function timeText(seconds){return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}
function update(force=false){
 const a=state.players[0],b=state.players[1],ended=state.finished;
 $('arena').dataset.phase=ended?'finished':'battle';
 $('arena').dataset.time=state.time;
 $('arena').dataset.captures=a.captures;
 $('arena').dataset.deployed=a.deployed;
 $('arena').dataset.casts=a.casts;
 $('arena').dataset.shifts=state.shifts;
 $('your-core').textContent=Math.ceil(a.hp)+' / '+RULES.core+(a.veil?' · shield '+Math.round(a.veil):'');
 $('cpu-core').textContent=Math.ceil(b.hp)+' / '+RULES.core+(b.veil?' · shield '+Math.round(b.veil):'');
 $('time').textContent=timeText(Math.max(0,Math.ceil(RULES.seconds-state.time)));
 $('gate').textContent=objective();
 $('energy').textContent='Energy '+a.energy.toFixed(1)+' / '+RULES.energy;
 $('energy-meter').value=a.energy;
 $('pick').textContent=selected?'Selected: '+pool[selected].name:'Select a unit or tactic.';
 const blocked=paused||leaving||ended;
 for(const [id,b] of cardNodes){
  const c=pool[id],k=a.cool[id]||0;
  b.setAttribute('aria-pressed',String(id===selected));
  b.disabled=blocked;b.querySelector('.card-meta').textContent=c.cost+' energy'+(k>state.time?' · '+Math.ceil(k-state.time)+'s recharge':'');
 }
 for(const [i,{launch,hold,label}] of laneNodes.entries()){
  const that=a.stance[i]==='hold',pending=selected?availability(state,0,selected,i):'Choose a card';
  launch.disabled=blocked||!selected||!!pending;hold.disabled=blocked;
  launch.title=pending;hold.setAttribute('aria-pressed',String(that));
  hold.textContent=that?'Advance '+lanes[i]:'Hold '+lanes[i];
  label.textContent=state.units.filter(u=>u.side===0&&u.lane===i).length+' allied · '+state.units.filter(u=>u.side===1&&u.lane===i).length+' CPU';
 }
 $('pause').disabled=ended||leaving;$('pause').textContent=paused?'Resume':'Pause';
 if(!ended&&!paused&&!leaving&&(state.last!==eventSeen||force)){
  eventSeen=state.last;$('status').textContent=state.last;
  if(state.log[0]?.includes('captured'))note(645,.20,.24);
  $('history').replaceChildren(...state.log.map(line=>el('li',line)));
 }
 if(ended&&$('status').dataset.finish!=='1'){
  $('status').dataset.finish='1';
  $('status').replaceChildren(document.createTextNode(state.last+' '+state.players[0].captures+'–'+state.players[1].captures+' gateways. '),
   button('Play again',start,'primary'),button('Edit deck',reset));
 }
 if(!ended)$('status').dataset.finish='';
}
function choose(id){if(!state||paused||leaving||state.finished||!deck.includes(id))return;selected=id;update();}
function place(lane){
 if(!selected||!state||paused||leaving||state.finished)return;
 const err=availability(state,0,selected,lane);
 if(err){$('status').textContent=err+'.';return;}
 if(deploy(state,0,selected,lane)){note(pool[selected].kind==='unit'?370:540,.17);update(true);portray();}
}
function stance(i){
 if(!state||paused||leaving||state.finished)return;
 if(setStance(state,0,i,state.players[0].stance[i]!=='hold'))update(true);
}
function makeControls(){
 laneNodes.length=0;cardNodes.clear();
 $('lane-controls').replaceChildren(...lanes.map((name,i)=>{
  const group=el('div','','lane-box');
  const launch=button('Deploy '+name,()=>place(i),'primary'),hold=button('Hold '+name,()=>stance(i)),label=el('span','','lane-member');
  launch.dataset.lane=i;hold.dataset.stance=i;group.append(launch,hold,label);laneNodes.push({launch,hold,label});return group;
 }));
 $('cards').replaceChildren(...deck.map(id=>{
  const c=pool[id],b=button('',()=>choose(id),'card');b.dataset.card=id;b.setAttribute('aria-label',c.name+', '+c.cost+' energy, '+desc(c));
  b.append(el('b',c.name),el('small','','card-meta'),el('small',desc(c)));cardNodes.set(id,b);return b;
 }));
}
function pause(value){
 if(!state||state.finished||leaving)return;
 paused=value;cancelAnimationFrame(raf);prev=0;lag=0;
 if(paused){$('status').textContent='Battle paused. Your battlefield is unchanged.';update();}
 else{$('status').textContent='Battle resumed.';update();raf=requestAnimationFrame(loop);}
}
function reset(){cancelAnimationFrame(raf);state=null;paused=false;leaving=false;selected=null;$('setup').hidden=false;$('arena').hidden=true;builder();$('start').focus();}
for(const n of names){const o=el('option',n);o.value=n;$('starter').append(o);}
$('starter').addEventListener('change',()=>{deck=starter[$('starter').value].slice();builder();});
$('restore').addEventListener('click',()=>{deck=starter[$('starter').value].slice();builder();});
$('editor').addEventListener('click',()=>{const on=$('builder').hidden;$('builder').hidden=!on;$('editor').setAttribute('aria-expanded',String(on));});
$('save-deck').addEventListener('click',()=>{try{if(legalDeck(deck))localStorage.setItem(deviceDeck,JSON.stringify(deck));builder();$('deck-status').textContent+=' · saved';}catch{$('deck-status').textContent+=' · storage unavailable';}});
$('load-deck').addEventListener('click',()=>{const d=readDeck();if(d){deck=d;builder();$('deck-status').textContent+=' · loaded';}});
$('start').addEventListener('click',start);
$('pause').addEventListener('click',()=>pause(!paused));
$('leave').addEventListener('click',()=>{
 if(state?.finished){reset();return;}
 if(!state)return;
 pause(true);leaving=true;update();
 $('status').replaceChildren(document.createTextNode('Leave and discard this battle? '),button('Keep battle',()=>{leaving=false;pause(false);}),button('Return to deck workshop',reset));
});
$('mute').addEventListener('click',()=>{muted=!muted;$('mute').setAttribute('aria-pressed',String(muted));$('mute').textContent=muted?'Unmute':'Mute';if(!muted)audio();if(bus)bus.gain.setValueAtTime(muted?0:.13,ctx.currentTime);});
$('full').hidden=typeof document.documentElement.requestFullscreen!=='function';
$('full').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
 catch{$('status').textContent='Full screen is unavailable on this browser.';}});
document.addEventListener('fullscreenchange',()=>{$('full').textContent=document.fullscreenElement?'Exit full screen':'Full screen';});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state&&!paused)pause(true);});
document.addEventListener('keydown',e=>{
 if(!state||state.finished||leaving||e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.target instanceof HTMLSelectElement)return;
 const key=e.key.toLowerCase();if(key==='escape'){e.preventDefault();pause(!paused);return;}
 if(paused)return;
 if('123456'.includes(key)&&key.length===1){e.preventDefault();choose(deck[Number(key)-1]);}
 if(['a','s','d'].includes(key)){e.preventDefault();const i=['a','s','d'].indexOf(key);if(e.shiftKey)stance(i);else place(i);}
});
canvas.addEventListener('click',e=>{
 if(!view)return;
 const r=canvas.getBoundingClientRect(),span=Math.min(r.width,r.height*710/400);
 const offset=e.clientX-r.left-(r.width-span)/2;
 if(offset>=0&&offset<=span)place(view.lane(offset/span*710));
});
builder();
