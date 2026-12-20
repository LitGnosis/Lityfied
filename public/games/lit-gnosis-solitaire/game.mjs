import {SUITS,GLYPH,RANK,DEAL_COUNT,deal,same,cardLabel,sourceCards,canMove,move,draw,hint,isWon} from './engine.mjs';
const $=id=>document.getElementById(id);
const el=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
const S=(zone,pile,index=-1)=>({zone,pile,index});
let state, selected=null, suggestion=null, past=[], mode='relaxed', started=0, elapsedMs=0, limit=12, paused=false, expired=false, view='solitaire';
let dragFrom=null, finger=null, suppressClick=0;
const text=(id,s)=>{$(id).textContent=s;};
const announce=s=>text('status',s);
const attr=(n,key,s)=>n.setAttribute(key,String(s));
const pos=(n,p)=>{
  if(!p) return;
  n.dataset.zone=p.zone;n.dataset.pile=p.pile;n.dataset.index=p.index;
};
const getPos=n=>n?.dataset.zone?S(n.dataset.zone,Number(n.dataset.pile),Number(n.dataset.index)):null;
const key=(n,key)=>{n.dataset.key=key;return n;};
const findKey=k=>[...document.querySelectorAll('[data-key]')].find(n=>n.dataset.key===k);
const getCtrl=n=>n?.closest?.('[data-zone]');
const button=(cls,label)=>{ const n=el('button',cls); n.type='button'; attr(n,'aria-label',label);return n; };
const set=(n,k,v)=>n.style.setProperty(k,String(v));
const savedKey='lityfied-solitaire-wave-one-saved-v1';
const timeSpent=()=>elapsedMs+(started?Math.max(0,performance.now()-started):0);
function freezeClock(){ if(started){elapsedMs=timeSpent();started=0;} }
const playable=()=>!paused&&!expired&&!isWon(state);
function updateTime(){
  $('time-label').hidden=mode!=='timed';
  $('pause').disabled=mode!=='timed'||expired||isWon(state)||!started&&!paused;
  $('pause').textContent=paused?'Resume clock':'Pause';
  if(mode!=='timed')return;
  const sec=Math.max(0,Math.ceil((limit*60000-timeSpent())/1000));
  text('time-label',Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'));
  if(sec===0&&!expired&&!isWon(state)){
    freezeClock();paused=false;expired=true;selected=suggestion=null;
    syncTimer();render();announce('Your time is up. Restart this deal or continue in Relaxed mode.');
  }
}
let timer=0;
function syncTimer(){
  if(timer){window.clearInterval(timer);timer=0;}
  if(mode==='timed'&&started&&!paused&&!expired&&view==='solitaire')timer=window.setInterval(updateTime,250);
  updateTime();
}
function startClock(){if(mode==='timed'&&!started&&!paused&&!expired){started=performance.now();syncTimer();}}
function resetClock(){started=elapsedMs=0;paused=expired=false;syncTimer();}
function pauseClock(message){
  if(mode!=='timed'||!started||paused||expired||isWon(state))return;
  freezeClock();paused=true;selected=suggestion=null;syncTimer();render();announce(message);
}
const synth={ctx:null,timer:0,step:0,wanted:false};
const notes=[48,55,60,64,52,55,59,64,50,57,62,65,48,55,59,62];
function stopMusic(){if(synth.timer){clearInterval(synth.timer);synth.timer=0;}if(synth.ctx?.state==='running')synth.ctx.suspend().catch(()=>{});}
function playMusic(){
  if(!synth.wanted||document.hidden||synth.timer)return;
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio){synth.wanted=false;return;}
  synth.ctx??=new Audio();
  const chime=()=>{
    if(synth.ctx.state!=='running')return;
    const ctx=synth.ctx, o=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime;
    o.type='sine';o.frequency.value=440*2**((notes[synth.step++%notes.length]-69)/12);
    gain.gain.value=0.0001;gain.gain.exponentialRampToValueAtTime(0.029,t+.04);gain.gain.exponentialRampToValueAtTime(.0001,t+.91);
    o.connect(gain).connect(ctx.destination);o.start();o.stop(t+.94);
  };
  synth.ctx.resume().then(chime).catch(()=>{});synth.timer=setInterval(chime,1050);
}
const legalTarget=(p,to)=>p&&to&&to.zone!=='stock'&&canMove(state,p,to);
const targetMatch=(a,b)=>a&&b&&a.zone===b.zone&&a.pile===b.pile;
function selectable(n,p,c) {
  pos(n,p);
  key(n,'c'+c.id);
  attr(n,'aria-pressed',same(selected,p));
  if(same(suggestion?.from,p)) n.classList.add('hint-from');
  n.draggable=!!sourceCards(state,p).length;
  return n;
}
function makeFace(c,p){
  const n=selectable(button('card face',cardLabel(c)),p,c);
  set(n,'--px',(c.rank-1)/12*100+'%');set(n,'--py',c.suit/3*100+'%');
  const badge=el('span','badge'+([1,3].includes(c.suit)?' red':''));
  attr(badge,'aria-hidden',true);badge.textContent=RANK[c.rank]+' '+GLYPH[c.suit];n.append(badge);
  return n;
}
function makeSlot(p,glyph,label){
  const b=button('slot',label);
  pos(b,p);key(b,p.zone+'-'+p.pile);
  b.textContent=glyph;
  return b;
}
function pile(tag,pile){
  const e=el('div','pile '+tag);e.dataset.dropZone=tag==='column'?'tableau':tag;e.dataset.dropPile=String(pile);return e;
}
function drawTop() {
  const top=$('top-row'), elements=[];
  const stock=pile('stock',0);
  const btn=state.stock.length?button('card back','Draw one card from stock. '+state.stock.length+' remain.'):button('slot',state.waste.length?'Recycle the waste into the stock':'Stock and waste are empty');
  pos(btn,S('stock',0));key(btn,'stock');btn.disabled=!state.stock.length&&!state.waste.length;
  if(state.stock.length){const badge=el('span','stock-count');badge.textContent=state.stock.length+' left';btn.append(badge);}
  else btn.textContent=state.waste.length?'↻':'∅';
  if(suggestion?.draw)btn.classList.add('hint-from');
  stock.append(btn);elements.push(stock);
  const waste=pile('waste',0);
  if(state.waste.length) waste.append(makeFace(state.waste.at(-1),S('waste',0,state.waste.length-1)));
  else {const label=el('span','slot');label.textContent='·';attr(label,'aria-label','Waste is empty');waste.append(label);}
  elements.push(waste);
  const spacer=el('div','spacer');attr(spacer,'aria-hidden',true);elements.push(spacer);
  for(let suit=0;suit<4;suit++){
    const f=pile('foundation',suit), c=state.foundation[suit].at(-1), target=S('foundation',suit);
    const item=c?makeFace(c,S('foundation',suit,state.foundation[suit].length-1)):makeSlot(target,GLYPH[suit],SUITS[suit]+' foundation. Place an Ace to start.');
    if(legalTarget(selected,target)) item.classList.add('drop');
    if(targetMatch(suggestion?.to,target)) item.classList.add('hint-to');
    f.append(item);elements.push(f);
  }
  top.replaceChildren(...elements);
}
function drawColumns(){
  $('columns').replaceChildren(...state.tableau.map((cards,p)=>{
    const column=pile('column',p), target=S('tableau',p);
    let up=0,down=0;
    if(!cards.length) {
      const slot=makeSlot(target,'K','Empty column '+(p+1)+', accepts a King');
      if(legalTarget(selected,target))slot.classList.add('drop');
      if(targetMatch(suggestion?.to,target))slot.classList.add('hint-to');
      column.append(slot);return column;
    }
    cards.forEach((c,i)=>{
      const n=c.up?makeFace(c,S('tableau',p,i)):el('span','card back');
      if(!c.up)attr(n,'aria-hidden',true);
      set(n,'--up',up);set(n,'--down',down);
      if(i===cards.length-1){
        if(legalTarget(selected,target))n.classList.add('drop');
        if(targetMatch(suggestion?.to,target))n.classList.add('hint-to');
        set(column,'--up-max',up);set(column,'--down-max',down);
      }
      c.up?up++:down++;
      column.append(n);
    });
    return column;
  }));
}
function render(focus){
  const active=focus??document.activeElement?.dataset.key;
  drawTop();drawColumns();
  text('deal-label','Deal '+String(state.number).padStart(2,'0'));
  text('score-label','Score '+state.score);
  $('undo').disabled=!past.length||paused||expired;$('hint').disabled=!playable();$('win').hidden=!isWon(state);$('loss').hidden=!expired;
  updateTime();
  if(active&&view==='solitaire') findKey(active)?.focus({preventScroll:true});
}
function newDeal(n, message){
  state=deal(n).state; $('deal-number').value=String(n);past=[];
  selected=suggestion=dragFrom=finger=null;
  resetClock();render();
  announce(message??('Deal '+n+'. Draw from the stock or choose a face-up card.'));
}
function change(next,message,focus){
  if(!next||!playable()) return;
  startClock();
  past.push(state);state=next;selected=suggestion=null;
  if(isWon(state)){freezeClock();syncTimer();message='All 52 cards are on the foundations. You won deal '+state.number+'!';}
  render(focus);announce(message);
}
function attempt(from,to,keepFocus=true){
  if(!playable())return false;
  const card=sourceCards(state,from)[0];
  if(!card||!legalTarget(from,to)) return false;
  const msg=cardLabel(card)+' moved to '+(to.zone==='tableau'?'column '+(to.pile+1):SUITS[to.pile]+' foundation')+'.';
  change(move(state,from,to),msg,keepFocus?'c'+card.id:null);
  return true;
}
function targetOf(n){
  const b=getCtrl(n), p=getPos(b);
  if(p&&p.zone!=='stock'&&p.zone!=='waste') return S(p.zone,p.pile);
  const zone=n?.closest?.('[data-drop-zone]');
  return zone&&['tableau','foundation'].includes(zone.dataset.dropZone)?S(zone.dataset.dropZone,Number(zone.dataset.dropPile)):null;
}
function tryDraw(){
  if(!playable()){if(paused)announce('Resume the clock to play.');return;}
  const wasStock=state.stock.length>0;
  const next=draw(state);
  if(next) change(next,wasStock?('Drew '+cardLabel(next.waste.at(-1))+'.'):'Waste recycled into the stock.','stock');
}
const board=document.querySelector('#solitaire .felt');
board.addEventListener('click',e=>{
  if(performance.now()<suppressClick)return;
  const ctrl=getCtrl(e.target);
  const p=getPos(ctrl);
  if(!p) {
    const to=targetOf(e.target);
    if(selected&&to) attempt(selected,to);
    return;
  }
  if(p.zone==='stock'){tryDraw();return;}
  if(!playable()){if(paused)announce('Resume the clock to play.');return;}
  if(same(selected,p)){selected=suggestion=null;render();announce('Selection cleared.');return;}
  if(selected&&attempt(selected,S(p.zone,p.pile)))return;
  const cards=sourceCards(state,p);
  if(cards.length){selected=p;suggestion=null;render();announce(cardLabel(cards[0])+' selected'+(cards.length>1?' with '+cards.length+' cards':'')+'. Choose a destination.');}
  else if(selected) announce(p.zone==='foundation'?'Build the foundation by matching suit from Ace upward.':'That move does not fit. Build down by alternating colors; empty columns take Kings.');
});
board.addEventListener('dragstart',e=>{
  const p=getPos(getCtrl(e.target));
  if(!sourceCards(state,p).length||!playable()){e.preventDefault();return;}
  dragFrom=p;
  if(e.dataTransfer){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','Lit Gnosis card');}
});
board.addEventListener('dragover',e=>{if(legalTarget(dragFrom,targetOf(e.target))){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='move';}});
board.addEventListener('drop',e=>{const to=targetOf(e.target);if(dragFrom&&to){e.preventDefault();attempt(dragFrom,to,false);}dragFrom=null;});
board.addEventListener('dragend',()=>{dragFrom=null;});
board.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'||!e.isPrimary||!playable())return;
  const control=getCtrl(e.target), p=getPos(control);
  if(!sourceCards(state,p).length)return;
  finger={x:e.clientX,y:e.clientY,from:p,id:e.pointerId,moved:false};
  control.setPointerCapture(e.pointerId);
});
board.addEventListener('pointermove',e=>{
  if(!finger||finger.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-finger.x,e.clientY-finger.y)>9)finger.moved=true;
});
board.addEventListener('pointerup',e=>{
  if(!finger||finger.id!==e.pointerId)return;
  const f=finger;finger=null;
  if(!f.moved)return;
  suppressClick=performance.now()+350;
  const to=targetOf(document.elementFromPoint(e.clientX,e.clientY));
  if(!to||!attempt(f.from,to,false))announce('Card returned. Choose a destination that accepts this rank and color.');
});
board.addEventListener('pointercancel',()=>{finger=null;});
$('undo').addEventListener('click',()=>{
  if(!past.length||paused||expired)return;
  const won=isWon(state);state=past.pop();selected=suggestion=null;
  if(won)startClock();render();announce('Last move undone.');
});
$('hint').addEventListener('click',()=>{
  suggestion=hint(state);selected=null;render();
  if(!suggestion){announce('No helpful move found. Try Undo or Restart.');return;}
  if(suggestion.draw){announce(state.stock.length?'Hint: draw from the stock.':'Hint: recycle the waste.');return;}
  const [c]=sourceCards(state,suggestion.from);
  announce('Hint: move '+cardLabel(c)+' to '+(suggestion.to.zone==='tableau'?'column '+(suggestion.to.pile+1):SUITS[suggestion.to.pile]+' foundation')+'.');
});
$('new-deal').addEventListener('click',()=>newDeal(Number($('deal-number').value)));
$('replay').addEventListener('click',()=>newDeal(state.number,'Restarted the same deal.'));
$('next-deal').addEventListener('click',()=>newDeal(state.number%DEAL_COUNT+1));
document.querySelectorAll('[data-mode]').forEach(n=>n.addEventListener('click',()=>{
  if(mode===n.dataset.mode)return;mode=n.dataset.mode;
  document.querySelectorAll('[data-mode]').forEach(b=>attr(b,'aria-pressed',b===n));
  resetClock();render();announce(mode==='timed'?'Timed mode. The clock starts on the next move.':'Relaxed mode. No clock.');
}));

$('pause').addEventListener('click',()=>{
  if(mode!=='timed'||expired||isWon(state))return;
  if(paused){paused=false;startClock();render();announce('Clock resumed.');}
  else pauseClock('Clock paused. Choose Resume clock to continue.');
});
$('loss-replay').addEventListener('click',()=>newDeal(state.number,'Restarted timed deal.'));
$('loss-relaxed').addEventListener('click',()=>{
 mode='relaxed';document.querySelectorAll('[data-mode]').forEach(b=>attr(b,'aria-pressed',b.dataset.mode===mode));resetClock();render();announce('Continuing this deal in Relaxed mode.');
});
$('time-limit').addEventListener('change',e=>{
  limit=Number(e.target.value);resetClock();render();announce('Timed round set to '+limit+' minutes. The clock starts on the next move.');
});
$('music').addEventListener('click',()=>{
  synth.wanted=!synth.wanted;if(synth.wanted)playMusic();else stopMusic();
  attr($('music'),'aria-pressed',synth.wanted);text('music',synth.wanted?'Music on':'Music off');
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopMusic();pauseClock('Clock paused while the page was hidden.');}
  else if(synth.wanted)playMusic();
});
function validCard(c){return c&&Number.isInteger(c.suit)&&c.suit>=0&&c.suit<4&&Number.isInteger(c.rank)&&c.rank>=1&&c.rank<=13&&c.id===c.suit*13+c.rank-1;}
function validState(x){
  if(!x||!Number.isInteger(x.number)||x.number<1||x.number>DEAL_COUNT||!Number.isInteger(x.score)||!Number.isInteger(x.moves)||x.moves<0||!Number.isInteger(x.recycles)||x.recycles<0)return false;
  if(!Array.isArray(x.stock)||!Array.isArray(x.waste)||!Array.isArray(x.tableau)||!Array.isArray(x.foundation)||x.tableau.length!==7||x.foundation.length!==4||!x.tableau.every(Array.isArray)||!x.foundation.every(Array.isArray))return false;
  const cards=[...x.stock,...x.waste,...x.tableau.flat(),...x.foundation.flat()];
  if(cards.length!==52||!cards.every(validCard)||new Set(cards.map(c=>c.id)).size!==52)return false;
  if(!x.foundation.every((p,s)=>p.every((c,i)=>c.suit===s&&c.rank===i+1)))return false;
  return x.tableau.every(p=>p.every((c,i)=>typeof c.up==='boolean'&&(!i||!p[i-1].up||c.up))&&(!p.length||p.at(-1).up));
}
$('save').addEventListener('click',()=>{
  try{
    localStorage.setItem(savedKey,JSON.stringify({version:1,state,past:past.slice(-100),mode,limit,elapsed:timeSpent()}));
    announce('Saved on this device. Resume from Settings & local save.');
  }catch{announce('This browser did not allow a local save. The current deal is still open.');}
});
$('load').addEventListener('click',()=>{
  try{
    const raw=localStorage.getItem(savedKey);
    if(!raw){announce('No saved deal found on this device.');return;}
    const data=JSON.parse(raw);
    if(data.version!==1||!validState(data.state)||!['timed','relaxed'].includes(data.mode)||![5,8,12,20].includes(data.limit)||!Number.isFinite(data.elapsed)||data.elapsed<0) throw new Error('Invalid saved deal');
    state=data.state;past=Array.isArray(data.past)?data.past.slice(-100).filter(x=>validState(x)&&x.number===state.number):[];
    selected=suggestion=null;mode=data.mode;limit=data.limit;started=0;elapsedMs=Math.min(data.elapsed,limit*60000);paused=mode==='timed'&&elapsedMs>0&&!isWon(state);expired=false;
    $('deal-number').value=String(state.number);$('time-limit').value=String(limit);
    document.querySelectorAll('[data-mode]').forEach(b=>attr(b,'aria-pressed',b.dataset.mode===mode));
    syncTimer();render();if(!expired)announce(paused?'Saved deal loaded. Choose Resume clock when ready.':'Saved deal loaded.');
  }catch{announce('The saved deal could not be read. The current deal is unchanged.');}
});

const screenButtons=[...document.querySelectorAll('[data-screen]')];
let compactScreen=false;
const isFull=()=>!!document.fullscreenElement||compactScreen;
function screenState(){
  screenButtons.forEach(button=>{attr(button,'aria-pressed',isFull());button.textContent=isFull()?'Exit full screen':'Full screen';});
}
async function toggleScreen(){
  if(document.fullscreenElement){
    try{await document.exitFullscreen();}catch{}
  } else if(compactScreen){
    compactScreen=false;document.documentElement.classList.remove('immersive');
  } else {
    try{
      if(!document.fullscreenEnabled||!document.documentElement.requestFullscreen)throw new Error('Native full screen unavailable');
      await document.documentElement.requestFullscreen();
    }catch{
      compactScreen=true;document.documentElement.classList.add('immersive');
      if(view==='solitaire')announce('Using compact full-screen layout. Choose Exit full screen to return.');
    }
  }
  screenState();
}
screenButtons.forEach(button=>button.addEventListener('click',toggleScreen));
document.addEventListener('fullscreenchange',screenState);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&compactScreen){compactScreen=false;document.documentElement.classList.remove('immersive');screenState();return;}
  if(e.key==='Escape'&&view==='solitaire'&&(selected||suggestion)){selected=suggestion=null;render();announce('Selection cleared.');}
});

const ORACLE=['The Receipt','The Mirror','The Script','The Pause','The Signal','The Evidence','The Witness','The Door'];
const PROMPTS=['What did I agree to without reading the cost?','What am I assuming rather than observing?','Which inherited rule am I following today?','What changes if I wait before answering?','What feeling needs a name before action?','What facts would change my interpretation?','How would I describe this without blame?','Which option have I not considered?'];
let order=[], mapped=new Set(), opened=[], previous=0, memoryTimer=0;
function resetMemory(){
  if(memoryTimer)window.clearTimeout(memoryTimer);memoryTimer=0;
  order=Array.from({length:16},(_,i)=>i%8);
  for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
  mapped=new Set();opened=[];previous=0;renderMemory();text('memory-status','Choose two cards to find a pair.');
}
function renderMemory(focus=null){
  const nodes=order.map((i,k)=>{
    const open=opened.includes(k)||mapped.has(k), matched=mapped.has(k);
    const b=button('memory-tile'+(open?' open':'')+(matched?' matched':''),'Position '+(k+1)+': '+(open?ORACLE[i]+(matched?', matched':''):'face down'));
    b.dataset.memory=String(k);attr(b,'aria-pressed',open);attr(b,'aria-disabled',matched);
    set(b,'--px',((i%4)/3)*100+'%');set(b,'--py',(i>3?100:0)+'%');
    if(open){const label=el('span','memory-title-card');label.textContent=ORACLE[i];b.append(label);}
    if(open) b.title=PROMPTS[i];
    return b;
  });
  $('memory-board').replaceChildren(...nodes); if(focus!==null)nodes[focus]?.focus({preventScroll:true});
}
$('memory-board').addEventListener('click',e=>{
  const target=e.target.closest('[data-memory]');if(!target||opened.length>=2)return;
  const k=Number(target.dataset.memory);
  if(mapped.has(k)||opened.includes(k))return;
  opened.push(k);
  if(opened.length===1){renderMemory(k);text('memory-status',ORACLE[order[k]]+' revealed. Pick one more card.');return;}
  previous++;
  if(order[opened[0]]===order[opened[1]]){
    opened.forEach(i=>mapped.add(i));opened=[];renderMemory(k);
    text('memory-status',mapped.size===16?'You matched all eight pairs in '+previous+' turns.':ORACLE[order[k]]+' matched. '+mapped.size/2+' of eight pairs.');
  } else {
    renderMemory(k);text('memory-status','No match. The two cards will turn over.');
    memoryTimer=window.setTimeout(()=>{opened=[];memoryTimer=0;renderMemory(k);text('memory-status','Choose a new pair.');},850);
  }
});
$('memory-reset').addEventListener('click',resetMemory);
document.querySelectorAll('[data-view]').forEach(n=>n.addEventListener('click',()=>{
  view=n.dataset.view;
  if(view!=='solitaire')pauseClock('Clock paused while you play Oracle Memory.');
  $('solitaire').hidden=view!=='solitaire';$('memory').hidden=view!=='memory';
  document.querySelectorAll('[data-view]').forEach(b=>attr(b,'aria-pressed',b===n));
  if(view==='memory'&&!order.length)resetMemory();
  syncTimer();
}));
for(let n=1;n<=DEAL_COUNT;n++){$('deal-number').add(new Option(String(n).padStart(2,'0'),String(n)));}
newDeal(1);
