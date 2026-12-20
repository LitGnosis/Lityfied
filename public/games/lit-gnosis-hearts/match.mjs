import {bot,create,directions,exchange,label,legal,pass,play,rank,round,settle,suit} from './engine.mjs';
const $=s=>document.getElementById(s), names=['You','Lantern · CPU','Cipher-9 · CPU','Vespera · CPU'], short=['You','Lantern','Cipher-9','Vespera'];
let g=create(), picked=new Set(), paused=false, timer=0, ctx, muted=true, fast=false, music=false, musicTimer=0, note=0, musicGain;
const say=t=>$('notice').textContent=t;
function sound(freq){
 if(muted)return;
 try{ctx??=new AudioContext();void ctx.resume();const o=ctx.createOscillator(),v=ctx.createGain(),t=ctx.currentTime;o.type='sine';o.frequency.value=freq;v.gain.setValueAtTime(.065,t);v.gain.exponentialRampToValueAtTime(.001,t+.18);o.connect(v);v.connect(ctx.destination);o.start(t);o.stop(t+.2)}catch{}
}
// Original four-bar Lantern Table motif. Written for this game and synthesized locally.
const motif=[48,55,60,58,51,58,63,60,46,53,58,55,43,50,55,58];
function musicStep(){
 if(!music||paused||document.hidden||!ctx||!musicGain)return;
 const midi=motif[note++%motif.length], o=ctx.createOscillator(),j=ctx.createGain(),t=ctx.currentTime;
 o.type='triangle';o.frequency.value=440*2**((midi-69)/12);
 j.gain.setValueAtTime(.0001,t);j.gain.exponentialRampToValueAtTime(.05,t+.05);j.gain.exponentialRampToValueAtTime(.0001,t+.77);
 o.connect(j);j.connect(musicGain);o.start(t);o.stop(t+.8);
}
function musicToggle(on){
 clearInterval(musicTimer);music=on;
 if(!on){if(musicGain)musicGain.gain.value=0;return}
 try{ctx??=new AudioContext();void ctx.resume();musicGain??=ctx.createGain();musicGain.disconnect();musicGain.connect(ctx.destination);musicGain.gain.value=.65;musicStep();musicTimer=setInterval(musicStep,415)}
 catch{music=false;$('music').checked=false;say('Optional audio is unavailable in this browser.')}
}
const zoom=()=>document.fullscreenElement||document.body.dataset.focus==='true';
function updateView(){$('view').textContent=zoom()?'Exit full screen':'Full screen';$('view').setAttribute('aria-pressed',String(Boolean(zoom())))}
$('view').onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen();
 else if(document.body.dataset.focus==='true')delete document.body.dataset.focus;
 else {try{if(!document.documentElement.requestFullscreen)throw Error();await document.documentElement.requestFullscreen()}catch{document.body.dataset.focus='true';window.scrollTo(0,0)}}
 updateView();
};
document.addEventListener('fullscreenchange',updateView);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.dataset.focus==='true'&&!document.querySelector('dialog[open]')){delete document.body.dataset.focus;updateView()}});
$('music').onchange=e=>musicToggle(e.target.checked);
function card(c,button,blocked=false){
 const n=document.createElement(button?'button':'div'), s=document.createElement('span'),r=rank(c);
 n.className='card';n.style.setProperty('--px',c%13/12*100+'%');n.style.setProperty('--py',suit(c)/3*100+'%');
 s.textContent=({11:'J',12:'Q',13:'K',14:'A'}[r]??r)+' '+'♠♥♣♦'[suit(c)];s.setAttribute('aria-hidden','true');if([1,3].includes(suit(c)))s.className='red';
 n.append(s);n.setAttribute('aria-label',label(c));n.title=label(c);
 if(button){n.type='button';n.dataset.card=c;n.dataset.blocked=blocked;n.setAttribute('aria-disabled',String(blocked));if(g.phase==='pass')n.setAttribute('aria-pressed',String(picked.has(c)));n.onclick=()=>choose(c)}
 else n.setAttribute('role','img');
 return n;
}
function unavailable(){return paused||Boolean(document.querySelector('dialog[open]'))}
function draw(){
 const focus=document.activeElement?.dataset.card, hand=$('hand'), choices=legal(g,0);
 $('round').textContent='Round '+g.number+' · '+g.target+'-point match';
 $('progress').textContent='Tricks '+g.completed+'/13';
 $('broken').textContent=g.broken?'Hearts broken':'Hearts unbroken';
 $('scores').replaceChildren(...names.map((name,p)=>{
  const e=document.createElement('div'),v=document.createElement('b');e.className='seat'+(g.turn===p&&g.phase==='play'&&g.trick.length<4?' turn':'');v.textContent=g.totals[p]+' pts'+(g.delta?' ('+(g.delta[p]?'+'+g.delta[p]:'+0')+')':'');e.append(name,v);return e;
 }));
 $('trick').replaceChildren(...names.map((n,p)=>{
  const e=document.createElement('div'), t=g.trick.find(x=>x.player===p);e.className='shown';e.setAttribute('role','group');e.setAttribute('aria-label',n);
  if(t)e.append(card(t.card,false));else{const empty=document.createElement('span');empty.className='slot';empty.setAttribute('aria-hidden','true');e.append(empty)}return e;
 }));
 hand.replaceChildren(...g.hands[0].map(c=>card(c,true,unavailable()||(g.phase!=='pass'&&!choices.includes(c)))));
 if(focus!==undefined){const old=hand.querySelector('[data-card="'+focus+'"]');(old||hand.querySelector('[data-blocked="false"]')||hand.firstElementChild)?.focus({preventScroll:true})}
 $('official').hidden=g.phase!=='pass';$('official').disabled=picked.size!==3||unavailable();
 $('official').textContent='Pass '+picked.size+'/3 '+directions[g.rotation];
 $('next').hidden=!['finished','result'].includes(g.phase);$('next').disabled=unavailable();$('next').textContent=g.phase==='finished'?'New match':'Next round';
 $('pause').textContent=paused?'Resume':'Pause';$('pause').setAttribute('aria-pressed',String(paused));
}
function announce(){
 if(paused){say('Match paused. Resume when you’re ready.');return}
 if(g.phase==='pass'){say('Choose three cards to pass '+directions[g.rotation]+'. '+picked.size+' selected.');return}
 if(g.phase==='finished'){let minimum=Math.min(...g.totals), winners=names.filter((_,p)=>g.totals[p]===minimum);say((g.moon>=0?short[g.moon]+' shot the moon. ':'')+(winners.length>1?'Tied for first: '+winners.join(', ')+'.':winners[0]==='You'?'You win the Lantern Table!':winners[0]+' wins the Lantern Table.')+' Lowest score: '+minimum+'.');return}
 if(g.phase==='result'){say('Round scored. '+(g.moon>=0?short[g.moon]+' shot the moon. ':'')+'Choose Next round.');return}
 if(g.trick.length===4){say('All four cards played. Scoring this trick.');return}
 const lead=g.last?short[g.last.winner]+' took the previous trick ('+g.last.points+' points). ':'';
 say(lead+(g.turn===0?'Your turn. Choose a legal card.':names[g.turn]+' is choosing a card.'));
}
function step(){
 clearTimeout(timer);draw();announce();
 if(unavailable()||g.phase!=='play')return;
 if(g.trick.length===4){timer=setTimeout(()=>{settle(g);sound(390);step()},fast?85:780);return}
 if(g.turn!==0){timer=setTimeout(()=>{const p=g.turn;play(g,p,bot(g,p));sound(240);step()},fast?35:320)}
}
function choose(c){
 if(unavailable())return;
 if(g.phase==='pass'){
  if(picked.has(c))picked.delete(c);else if(picked.size<3)picked.add(c);else{say('Deselect a card before picking a different one.');return}sound(450);step();return;
 }
 if(!play(g,0,c)){say(g.turn!==0?'Wait for your turn.':'That card doesn’t follow the trick rules. Legal cards are highlighted.');return}
 sound(550);step();
}
$('official').onclick=()=>{
 const before=[...g.hands[0]];
 if(exchange(g,[Array.from(picked),...g.hands.slice(1).map(pass)])){
  picked.clear();step();say('Received '+g.hands[0].filter(c=>!before.includes(c)).map(label).join(', ')+'. '+$('notice').textContent);
  ($('hand').querySelector('[data-blocked="false"]')||$('hand').firstElementChild)?.focus({preventScroll:true});
 }
};
function newMatch(){g=create(Number($('target').value));picked.clear();paused=false;step()}
$('next').onclick=()=>{if(g.phase==='finished')newMatch();else if(g.phase==='result'){g=round(g);picked.clear();step()}};
$('pause').onclick=()=>{paused=!paused;step()};
$('help').onclick=()=>{$('rules').showModal();step()};
$('settings').onclick=()=>{$('preferences').showModal();step()};
$('rules').addEventListener('close',step);$('preferences').addEventListener('close',step);
$('audio').onchange=e=>{muted=!e.target.checked;sound(500)};$('fast').onchange=e=>{fast=e.target.checked};
$('restart').onclick=()=>{$('preferences').close();$('confirm').showModal();step()};
$('confirm').addEventListener('close',()=>{if($('confirm').returnValue==='restart')newMatch();else step();$('confirm').returnValue=''});
step();
