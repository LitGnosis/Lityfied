import {createDuel,startDuel,chooseCard,cardAvailability,togglePause,advanceDuel,CARDS,ATTACKS} from './game-core.js';
const $=id=>document.getElementById(id),cards=$('cards'),controls=['clarify','verify','limit','redirect','reset'];
let seed=0,state=createDuel(seed),muted=true,ctx=null,previous=performance.now(),lastMessage='',lastPhase='';
const cardButtons=controls.map((id,index)=>{
 const c=CARDS[id],b=document.createElement('button');b.type='button';b.className='play-card';b.dataset.card=id;
 for(const [cls,text] of [['shortcut','KEY '+(index+1)],['icon',c.icon],['card-name',c.label],['card-desc',c.desc],['cost',c.cost+' energy']]){const span=document.createElement('span');span.className=cls;span.textContent=text;b.append(span);}
 b.addEventListener('click',()=>play(id));cards.append(b);return b;
});
function sound(kind){
 if(muted||!ctx||ctx.state!=='running')return;
 const notes=kind==='counter'?[392,523.25,659.25]:kind==='won'?[392,523.25,659.25,783.99]:kind==='miss'?[180,130]:kind==='reset'?[261.63,392]:[293.66];
 for(let j=0;j<notes.length;j++){const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+j*.075;o.type='sine';o.frequency.setValueAtTime(notes[j],t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.032,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.20);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.21);}
}
function tick(){const now=performance.now(),dt=Math.max(0,(now-previous)/1000);previous=now;if(state.phase==='playing')advanceDuel(state,dt);}
function play(id){tick();if(chooseCard(state,id)){sound(state.phase==='won'?'won':state.result?.kind);render();}else render();}
function focusDuel(){if(matchMedia('(max-width: 740px)').matches){const arena=document.querySelector('.arena');arena.tabIndex=-1;arena.focus({preventScroll:true});requestAnimationFrame(()=>window.scrollTo(0,0));}}
function begin(){if(state.phase==='ready'){startDuel(state);previous=performance.now();sound('start');render();focusDuel();}}
function restart(same=false){if(!same)seed=(seed+1)%3;$('rival').value=String(seed);state=createDuel(seed,$('difficulty').value);startDuel(state);previous=performance.now();lastMessage='';lastPhase='';render();focusDuel();}
function pause(){tick();if(togglePause(state)){previous=performance.now();render();}}
async function toggleSound(){
 if(muted){try{ctx??=new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();muted=false;sound('start');}catch{muted=true;}}
 else{muted=true;ctx?.suspend().catch(()=>{});}render();
}
function set(id,text){const e=$(id);if(e.textContent!==String(text))e.textContent=String(text);}
function render(){
 set('composure',state.composure+'%');$('composure-meter').value=state.composure;
 set('shield',state.shield+' / 150');$('shield-meter').value=state.shield;
 set('energy',state.energy+' / 10');$('energy-meter').value=state.energy;
 const secs=Math.max(0,Math.ceil(state.limit-state.elapsed));set('timer',Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0'));$('timer-bar').value=state.limit-state.elapsed;
 set('opponent',state.opponent.name);set('opponent-style',state.opponent.title);
 set('score',state.score);set('streak',state.streak);set('counters',state.counters);
 const live=state.phase==='playing'&&state.stage==='incoming';$('window-wrap').hidden=!live;$('window').max=state.mode==='relaxed'?9:state.mode==='expert'?4.5:6;$('window').value=live?state.remaining:0;
 if(state.phase==='won'||state.phase==='lost'){
   set('round',state.phase==='won'?'VICTORY':'DUEL ENDED');set('tactic',state.phase==='won'?'Boundary held.':'Take another round.');
   set('threat',state.phase==='won'?'You broke the pressure shield while preserving your composure.':'The pressure overcame your response. Rebuild your strategy and try again.');
   set('hint','Score '+state.score+' · '+state.counters+' clean counters · best streak '+state.best);
 }else if(state.phase==='paused'){set('round','Round '+state.round);set('tactic','Paused');set('threat','The clock is stopped.');set('hint','Resume when you are ready.');}
 else if(live){const attack=ATTACKS[state.attack];set('round','Round '+state.round+' · Incoming tactic');set('tactic',attack.label);set('threat',attack.line);set('hint',attack.hint);}
 else if(state.phase==='playing'&&state.stage==='result'){set('round','Round '+state.round+' · Response');set('tactic',state.result?.kind==='counter'?'Clean counter':state.result?.kind==='reset'?'Grounded':state.result?.kind==='miss'?'Window closed':'Partial response');set('threat',state.lastCard&&state.result?.kind!=='miss'?CARDS[state.lastCard].line:state.result?.message||'');set('hint',state.result?.message||'');}
 else{set('round','Ready to duel');set('tactic','Observe before reacting.');set('threat','Each opponent uses four different conversational pressure tactics. Select a matching response.');set('hint','A good counter weakens the shield; consecutive counters earn bonus damage.');}
 for(const b of cardButtons){const id=b.dataset.card,a=cardAvailability(state,id);b.disabled=!a.enabled;b.querySelector('.cost').textContent=a.enabled?CARDS[id].cost+' energy':a.reason;b.classList.toggle('chosen',state.lastCard===id&&state.stage==='result');}
 $('start').disabled=state.phase!=='ready';$('pause').disabled=!['playing','paused'].includes(state.phase);$('pause').textContent=state.phase==='paused'?'Resume':'Pause';$('restart').disabled=state.phase==='ready';$('rematch').disabled=state.phase==='ready';$('rival').disabled=['playing','paused'].includes(state.phase);$('difficulty').disabled=['playing','paused'].includes(state.phase);$('mute').setAttribute('aria-pressed',String(muted));$('mute').textContent=muted?'Sound off':'Sound on';
 document.body.classList.toggle('win',state.phase==='won');document.body.classList.toggle('loss',state.phase==='lost');
 if(lastMessage!==state.message){set('announcement',state.message);lastMessage=state.message;$('journal').replaceChildren(...state.history.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));}
 if(lastPhase!==state.phase){document.body.dataset.phase=state.phase;lastPhase=state.phase;}
}
$('start').addEventListener('click',begin);$('pause').addEventListener('click',pause);$('restart').addEventListener('click',()=>restart());$('rematch').addEventListener('click',()=>restart(true));
function configure(){seed=Number($('rival').value);state=createDuel(seed,$('difficulty').value);lastMessage='';lastPhase='';render();}
$('rival').addEventListener('change',configure);$('difficulty').addEventListener('change',configure);$('mute').addEventListener('click',()=>void toggleSound());
document.addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,textarea,select,[contenteditable]'))return;const k=e.key.toLowerCase();if('12345'.includes(k)&&k.length===1){e.preventDefault();play(controls[Number(k)-1]);}else if(k==='p'){e.preventDefault();pause();}else if(k==='m'){e.preventDefault();void toggleSound();}else if(k==='r'&&state.phase!=='ready'){e.preventDefault();restart();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.phase==='playing')pause();});
const timer=setInterval(()=>{if(state.phase==='playing'){const before=state.result;tick();if(state.result&&state.result!==before)sound(state.phase==='won'?'won':state.result.kind);render();}},100);
window.addEventListener('pagehide',()=>{clearInterval(timer);if(ctx)ctx.close().catch(()=>{});},{once:true});
render();


