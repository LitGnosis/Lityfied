import {classes,cards,catalogue,starters} from './cards.mjs';
import {MAX,validDeck,match,targets,canPlay,cast,attackTargets,attack,end,runAI,power} from './engine.mjs';
const $=id=>document.getElementById(id);
const info=Object.fromEntries(classes.map(c=>[c.key,c]));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const names=Object.keys(starters);
const deckKey='lityfied-oracle-wars-local-deck-v1';
const savedDeck=()=>{try{const list=JSON.parse(localStorage.getItem(deckKey));return validDeck(list)?list:null;}catch{return null;}};
let scoreTimer=0,scoreBeat=0;
let localDuel=false,handoff=false;
let deck=starters[names[0]].slice(), game=null, selection=null, options=[], paused=false, leaving=false, muted=false, timer=0, previousMove=0, ctx,gain;
const button=(text,run,className='')=>{const n=document.createElement('button');n.type='button';n.textContent=text;n.className=className;n.addEventListener('click',run);return n;};
const el=(tag,text,className='')=>{const n=document.createElement(tag);n.className=className;if(text)n.textContent=text;return n;};
const say=message=>{$('status').textContent=message;};
function audio(){
 if(muted)return;
 try{
  if(!ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
    ctx=new A();gain=ctx.createGain();gain.gain.value=.13;gain.connect(ctx.destination);}
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
 }catch{/* Audio is optional. */}
}
function soundtrack(){
 if(scoreTimer)return;
 const melody=[0,7,12,7,3,10,15,10,5,12,17,12,2,9,14,9];
 scoreTimer=setInterval(()=>{
   if(muted||paused||leaving||!game||game.phase!=='active'||!ctx||ctx.state!=='running')return;
   const index=scoreBeat++ % melody.length;
   tone(110*Math.pow(2,melody[index]/12),.11,.31,'triangle');
   if(index%4===0)tone(55*Math.pow(2,melody[index]/12),.14,.36,'sine');
 },460);
}
function stopSoundtrack(){clearInterval(scoreTimer);scoreTimer=0;scoreBeat=0;}
function tone(pitch,peak=.5,length=.125,wave='sine'){
 if(muted||!ctx||ctx.state!=='running')return;const t=ctx.currentTime,o=ctx.createOscillator(),v=ctx.createGain();
 o.type=wave;o.frequency.value=pitch;v.gain.setValueAtTime(peak,t);v.gain.exponentialRampToValueAtTime(.001,t+length);
 o.connect(v).connect(gain);o.start(t);o.stop(t+length+.018);o.onended=()=>{o.disconnect();v.disconnect();};
}
const describe=(c,u=null)=>c.kind==='action'?c.text:
  (u?power(u):c.attack)+' attack · '+(u?u.health:c.health)+' health'+((u?.traits||c.traits).length?' · '+(u?.traits||c.traits).join(', '):'')+
  (!u&&c.arrive?' · '+({draw:'draw on summon',heal:'heal on summon',disarm:'strip opposing Wards',rally:'rally allies this turn',renew:'strengthen an ally'}[c.arrive]):'');
function renderDeck(focus=null){
 const legal=validDeck(deck), unitCount=deck.filter(id=>catalogue[id].kind==='unit').length;
 $('deckStatus').textContent=deck.length+'/12 cards · '+new Set(deck).size+' distinct · '+unitCount+' characters'+(legal?' · ready':' · not yet legal');
 $('start').disabled=!legal;$('save-deck').disabled=!legal;$('load-deck').disabled=!savedDeck();
 $('catalogue').replaceChildren(...classes.map(cls=>{
   const group=el('section','','catalogue-class');group.append(el('h4',cls.icon+' '+cls.name+' · '+cls.motif));
   const row=el('div','','catalogue-items');
   for(const card of cards.filter(c=>c.cls===cls.key)){
     const tile=el('article','','catalogue-item'), qty=deck.filter(id=>id===card.id).length;
     tile.append(el('b',card.name+' · '+card.cost+' energy'),el('small',describe(card)));
     const controls=el('div','','row');
     const remove=button('−',()=>{const i=deck.indexOf(card.id);if(i>=0)deck.splice(i,1);renderDeck({id:card.id,action:'remove'});});
     const add=button('+',()=>{if(deck.length<MAX.deck&&qty<MAX.copies)deck.push(card.id);renderDeck({id:card.id,action:'add'});});
     for(const [action,b] of [['remove',remove],['add',add]]){
       b.dataset.id=card.id;b.dataset.action=action;b.setAttribute('aria-label',action+' '+card.name);
     }
     remove.disabled=!qty;add.disabled=qty>=MAX.copies||deck.length>=MAX.deck;
     controls.append(remove,el('span',String(qty)),add);tile.append(controls);row.append(tile);
   }
   group.append(row);return group;
 }));
 if(focus){
  const n=$('catalogue').querySelector('[data-id="'+focus.id+'"][data-action="'+focus.action+'"]');
  const alt=$('catalogue').querySelector('[data-id="'+focus.id+'"]:not([disabled])');
  ((!n?.disabled&&n)||alt||$('start')).focus({preventScroll:true});
 }
}
function activeSeat(){return localDuel?game?.turn??0:0;}
function seatLabel(i){return localDuel?'Player '+(i+1):i===0?'You':'CPU opponent';}
function blocked(){return paused||leaving||handoff||game?.phase!=='active';}
function clearSelection(){selection=null;options=[];}
function matchStart(){
 if(!validDeck(deck))return;
 audio(); paused=false;leaving=false;clearSelection();previousMove=0;
 localDuel=$('play-mode').value==='local';handoff=localDuel;
 const rival=localDuel?starters[$('rival-deck').value]:starters[names[1+(Math.random()<.5?0:1)]];
 game=match(deck,rival,Math.random,{localDuel});
 soundtrack();$('setup').hidden=true;$('arena').hidden=false;render();$('status').focus({preventScroll:true});
}
function cardButton(c,run,enabled,{u=null,hand=false,chosen=false,target=false}={}){
 const n=button('',run,'card'),style=info[c.cls];
 n.style.setProperty('--class-color',style.color);n.disabled=!enabled;
 const image=el('img');image.src='./art/'+c.cls+'.svg';image.alt='';image.width=160;image.height=80;
 n.append(image,el('b',c.name),el('small',(hand?c.cost+' energy · ':'')+describe(c,u)));
 n.setAttribute('aria-label',c.name+', '+(hand?c.cost+' energy, ':'')+describe(c,u));
 if(hand||u?.ready)n.setAttribute('aria-pressed',String(chosen));
 if(target)n.classList.add('valid-target');
 return n;
}
function option(seat,uid){return options.some(x=>x.seat===seat&&x.uid===uid);}
function resolve(target=null){
 if(!selection||blocked())return;
 const {kind,ref}=selection,ok=kind==='play'?cast(game,activeSeat(),ref,target):attack(game,activeSeat(),ref,target);
 if(ok){clearSelection();tone(kind==='attack'?360:525);render();$('status').focus({preventScroll:true});}
}
function selectCard(h){
 if(blocked()||!canPlay(game,activeSeat(),h.iid))return;
 const c=catalogue[h.id];
 selection={kind:'play',ref:h.iid,title:c.name};options=targets(game,activeSeat(),c)||[];
 if(c.kind==='unit'||!options.length){resolve();return;}
 render();$('status').focus({preventScroll:true});
}
function selectAttacker(u){
 if(blocked())return;options=attackTargets(game,activeSeat(),u.iid);if(!options.length)return;
 selection={kind:'attack',ref:u.iid,title:catalogue[u.id].name};render();$('status').focus({preventScroll:true});
}
function drawSeat(index){
 const mine=index===activeSeat();const p=game.seats[index],area=mine?$('player'):$('opponent');
 const heading=el('strong',seatLabel(index)+' · Oracle');
 const armed=p.armed?(mine&&!handoff?' · '+(p.armed==='counterHit'?'Candle Ward armed':'False Door armed'):' · Counter armed'):'';
 const stats=el('span',Math.max(0,p.health)+' HP · '+p.energy+'/'+p.maximum+' energy · '+p.deck.length+' deck · '+p.hand.length+' hand'+armed,'seat-stats');
 area.replaceChildren(heading,stats);
 if(option(index,null)&&!blocked()){const n=button(localDuel?'Target '+seatLabel(index)+' Oracle':'Target CPU Oracle',()=>resolve({seat:index,uid:null}),'valid-target');area.append(n);}
}
function drawField(index){
 const mine=index===activeSeat(),f=mine?$('own-field'):$('enemy-field'),field=game.seats[index].field;f.setAttribute('aria-label',localDuel?seatLabel(index)+' characters':mine?'Your characters':'Computer characters');
 if(!field.length){f.replaceChildren(el('p',localDuel?seatLabel(index)+' has no characters.':mine?'Your summoning row is empty.':'The CPU has no characters.','empty'));return;}
 f.replaceChildren(...field.map(u=>{
   const target=option(index,u.iid),canAttack=mine&&!selection&&attackTargets(game,activeSeat(),u.iid).length>0;
   return cardButton(catalogue[u.id],()=>target?resolve({seat:index,uid:u.iid}):selectAttacker(u),!blocked()&&(target||canAttack),{u,target,chosen:selection?.ref===u.iid});
 }));
}
function reset(){clearTimeout(timer);stopSoundtrack();game=null;handoff=false;clearSelection();paused=false;leaving=false;$('arena').hidden=true;$('setup').hidden=false;renderDeck();$('start').focus();}
function render(){
 clearTimeout(timer); if(!game)return;
 const seat=activeSeat(),my=game.seats[seat],finished=game.phase==='finished';
 $('arena').dataset.phase=game.phase;$('arena').dataset.turn=String(game.turn);$('arena').dataset.moves=String(game.moves);
 $('pause').textContent=paused?'Resume':'Pause'; $('pause').disabled=finished||leaving;
 $('end').disabled=(!localDuel&&game.turn!==0)||blocked();
 $('cancel').hidden=!selection||blocked();
 drawSeat(1-seat);drawSeat(seat);drawField(1-seat);drawField(seat);
 const cover=localDuel&&handoff&&!finished, hideHand=cover||(localDuel&&finished);
 $('handoff').hidden=!cover;$('handoff-ready').disabled=paused||leaving;
 $('handoff-title').textContent='Pass the device to '+seatLabel(seat);
 $('hand-title').hidden=hideHand;$('hand-title').textContent=localDuel?seatLabel(seat)+' · hand':'Your hand';
 $('hand').hidden=hideHand;$('hand').replaceChildren(...(hideHand?[]:my.hand.map(h=>cardButton(catalogue[h.id],()=>selectCard(h),
  !blocked()&&canPlay(game,seat,h.iid),{hand:true,chosen:selection?.ref===h.iid}))));
 $('history').replaceChildren(...game.history.map(entry=>el('li',entry)));
 if(game.moves!==previousMove){
   previousMove=game.moves;const board=$('board');board.dataset.effect=game.effect;board.classList.remove('effect');void board.offsetWidth;board.classList.add('effect');
 }
 if(leaving){say('Leave this duel? The current match will be lost.');$('status').append(button('Keep playing',()=>{leaving=false;render();}),button('Return to deck workshop',reset));return;}
 if(finished){stopSoundtrack();say(game.history[0]);$('status').append(document.createTextNode(' '),button('Rematch',matchStart,'primary'),button('Edit deck',reset));return;}
 if(paused){say('Duel paused. Resume when ready.');return;}
 if(cover){say('Round '+game.round+' · Pass to '+seatLabel(seat)+'.');return;}
 if(selection){say(selection.title+(selection.kind==='attack'?': choose a legal defender or Oracle.':': choose a legal target.'));return;}
 const since=game.history[0]||'';
 if(localDuel||game.turn===0){say('Round '+game.round+' · '+(localDuel?seatLabel(seat)+'’s turn.':'Your turn.')+' '+since);return;}
 say('Round '+game.round+' · CPU turn. '+since);
 timer=setTimeout(()=>{if(game?.turn!==1||paused||leaving)return;const before=game.moves;runAI(game);if(before!==game.moves)tone(250);render();},reduced.matches?135:315);
}
for(const name of names){const o=el('option',name);o.value=name;$('starter').append(o);$('rival-deck').append(o.cloneNode(true));}
$('rival-deck').value=names[1];$('play-mode').addEventListener('change',()=>{$('rival-deck-label').hidden=$('play-mode').value!=='local';});
$('handoff-ready').addEventListener('click',()=>{if(!localDuel||!handoff||paused||leaving||game?.phase!=='active')return;handoff=false;render();$('status').focus({preventScroll:true});});
$('starter').addEventListener('change',()=>{deck=starters[$('starter').value].slice();renderDeck();});
$('restore').addEventListener('click',()=>{deck=starters[$('starter').value].slice();renderDeck();});
$('clear').addEventListener('click',()=>{deck=[];renderDeck();});
$('save-deck').addEventListener('click',()=>{
 if(!validDeck(deck))return;
 try{localStorage.setItem(deckKey,JSON.stringify(deck));renderDeck();$('deckStatus').textContent+=' · saved on this device';}
 catch{$('deckStatus').textContent+=' · local storage unavailable';}
});
$('load-deck').addEventListener('click',()=>{const saved=savedDeck();if(!saved)return;deck=saved;renderDeck();$('deckStatus').textContent+=' · saved deck loaded';});
window.addEventListener('pagehide',stopSoundtrack);
$('start').addEventListener('click',matchStart);
$('edit').addEventListener('click',()=>{const area=$('builder');area.hidden=!area.hidden;$('edit').setAttribute('aria-expanded',String(!area.hidden));});
$('pause').addEventListener('click',()=>{paused=!paused;render();});
$('cancel').addEventListener('click',()=>{clearSelection();render();});
$('leave').addEventListener('click',()=>{if(game.phase==='finished'){reset();return;}leaving=true;render();});
$('end').addEventListener('click',()=>{if(blocked())return;clearSelection();if(end(game,activeSeat())){handoff=localDuel;render();$('status').focus({preventScroll:true});}});
$('mute').addEventListener('click',()=>{muted=!muted;$('mute').textContent=muted?'Unmute':'Mute';$('mute').setAttribute('aria-pressed',String(muted));if(!muted)audio();if(gain)gain.gain.setValueAtTime(muted?0:.13,ctx.currentTime);});
$('fullscreen').hidden=typeof document.documentElement.requestFullscreen!=='function';
$('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{say('Full screen is unavailable in this browser.');}});
document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'Exit full screen':'Full screen';});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game?.phase==='active'&&!paused&&!leaving){paused=true;render();}});
document.addEventListener('keydown',event=>{if(event.key!=='Escape'||!game||leaving||game.phase!=='active')return;
  if(selection)clearSelection();else paused=!paused;render();
});
renderDeck();
