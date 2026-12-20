import {deal,bid,legal,play,finishTrick,cpuBid,cpuCard,winner,glyph,name,value} from './engine.mjs';
const $=id=>document.getElementById(id);
const seats=['South · You','West · CPU rival','North · CPU partner','East · CPU rival'];
const plain=['South','West','North','East'];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let game=null, paused=false, timer=0, muted=false, context, gain;
const message=s=>{$('status').textContent=s;};
function enableSound(){
  if(muted)return;
  try{
    if(!context){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      context=new Audio();gain=context.createGain();gain.gain.value=.13;gain.connect(context.destination);
    }
    if(context.state==='suspended')context.resume().catch(()=>{});
  }catch{}
}
function tone(pitch,length=.10){
  if(muted||!context||context.state!=='running')return;
  const oscillator=context.createOscillator(), envelope=context.createGain(), now=context.currentTime;
  oscillator.type='sine';oscillator.frequency.value=pitch;envelope.gain.setValueAtTime(.6,now);
  envelope.gain.exponentialRampToValueAtTime(.001,now+length);
  oscillator.connect(envelope).connect(gain);oscillator.start(now);oscillator.stop(now+length+.015);
  oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect();};
}
const control=(label, action, style='')=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.className=style;b.addEventListener('click',action);return b;
};
const brief=c=>({1:'A',11:'J',12:'Q',13:'K'}[c.rank]||c.rank)+glyph[c.suit];
function card(c,button=false,eligible=false) {
  const node=document.createElement(button?'button':'div');
  node.className='card';node.dataset.suit=String(c.suit);
  node.style.setProperty('--x',(c.rank-1)/12*100+'%');node.style.setProperty('--y',c.suit/3*100+'%');
  node.setAttribute('aria-label',name(c));if(!button)node.setAttribute('role','img');
  const label=document.createElement('b');label.textContent=brief(c);label.setAttribute('aria-hidden','true');node.append(label);
  if(button){node.disabled=!eligible;node.type='button';node.dataset.card=String(c.id);node.addEventListener('click',()=>{
    if(paused || !play(game,0,c.id))return;
    tone(330);update();$('status').focus({preventScroll:true});
  });}
  return node;
}
function dealAgain(initial) {
  clearTimeout(timer);enableSound();paused=false;
  game=initial?deal(Math.random,3,Number($('target').value)):deal(Math.random,(game.dealer+1)%4,game.target,game);
  update();
}
function board() {
  if(!game)return;
  const {phase,round,tricks,scores,bags,counts,bids,turn,table}=game;
  $('board').dataset.phase=phase;$('board').dataset.turn=turn;
  $('round').textContent='Hand '+round+' · Trick '+Math.min(13,tricks+1)+'/13 · '+(game.broken?'Spades broken':'Spades unbroken');
  $('us').textContent=scores[0]+' points · '+bags[0]+' bags';$('them').textContent=scores[1]+' points · '+bags[1]+' bags';
  seats.forEach((text,seat)=>{
    const el=$('seat'+seat), info=document.createElement('small');
    info.textContent='Bid '+(bids[seat]===0?'nil':bids[seat]??'—')+' · Tricks '+counts[seat];
    el.replaceChildren(text,info);el.classList.toggle('current',!paused&&['bid','play'].includes(phase)&&turn===seat);
  });
  const cards=table.length?table:phase==='round'||phase==='match'?game.last?.cards||[]:[];
  $('trick').replaceChildren(...cards.map(({seat,card:c})=>{
    const tile=document.createElement('div'), label=document.createElement('span');tile.className='played';label.textContent=plain[seat];tile.append(card(c),label);return tile;
  }));
  const options=new Set(paused?[]:legal(game,0).map(c=>c.id));
  $('hand').replaceChildren(...game.hands[0].map(c=>card(c,true,options.has(c.id))));
}
function describeResult(){
  const results=game.ledger.map((row,i)=>{
    const sign=x=>x>0?'+'+x:String(x);
    return (i===0?'Your team':'Rival team')+': '+row.active+'/'+row.total+' contract tricks, nil '+sign(row.nil)+', '+row.newBags+' bags'+(row.penalty?', −'+row.penalty+' bag penalty':'')+', hand '+sign(row.delta)+'.';
  }).join(' ');
  return (game.phase==='match'?(game.winner===0?'Your team wins! ':'Rival team wins. '):'Hand complete. ')+results;
}
function update() {
  clearTimeout(timer);
  $('pause').disabled=!game||['round','match'].includes(game.phase);
  $('pause').textContent=paused?'Resume':'Pause';
  $('new').textContent=game?'New match':'Start match';
  $('target').disabled=!!game&&!['round','match'].includes(game.phase);
  const actions=$('actions');actions.replaceChildren();board();
  if(!game)return;
  if(paused){message('Match paused. Resume to continue.');return;}
  const {phase,turn}=game;
  if(phase==='bid'&&turn===0){
    message('Your bid. Estimate how many tricks you can win, or choose nil.');
    const label=document.createElement('label');label.append('Bid ');
    const select=document.createElement('select');select.id='bid';select.name='bid';select.setAttribute('aria-label','Your bid');
    for(let i=0;i<=13;i++){const o=document.createElement('option');o.value=i;o.textContent=i===0?'Nil (0)':String(i);select.append(o);}
    select.value=cpuBid(game.hands[0]);label.append(select);
    const submit=control('Place bid',()=>{enableSound();if(bid(game,0,Number(select.value))){tone(420);update();$('status').focus({preventScroll:true});}},'go');
    actions.append(label,submit);return;
  }
  if(phase==='round'||phase==='match'){
    message(describeResult());tone(phase==='match'&&game.winner===0?660:410,.20);
    actions.append(control(phase==='round'?'Deal next hand':'Play another match',()=>dealAgain(phase==='match'),'go'));return;
  }
  if(phase==='play'&&turn===0){
    message(game.table.length?'Your turn. Follow '+['spades','hearts','clubs','diamonds'][game.table[0].card.suit]+' if you can.':'Your turn to lead. Choose a playable card.');
    return;
  }
  if(phase==='trick')message(plain[winner(game.table)]+' takes the trick.');
  else message(seats[turn]+(phase==='bid'?' is bidding.':' is choosing a card.'));
  const delay=phase==='trick'?(reduced.matches?260:650):(reduced.matches?100:285);
  timer=setTimeout(()=>{
    if(paused||!game)return;
    if(game.phase==='trick'){finishTrick(game);tone(530);}
    else if(game.phase==='bid')bid(game,turn,cpuBid(game.hands[turn]));
    else {const next=cpuCard(game,turn);if(next){play(game,turn,next.id);tone(255);}}
    update();
  },delay);
}
$('new').addEventListener('click',()=>{
  if(game&&!['round','match'].includes(game.phase)){
    clearTimeout(timer);paused=true;update();
    message('A new match discards the current hand and score.');
    $('actions').append(control('Restart match',()=>dealAgain(true),'go'),control('Keep this match',()=>{paused=false;update();}));
  } else dealAgain(true);
});
$('pause').addEventListener('click',()=>{if(game){paused=!paused;update();}});
$('mute').addEventListener('click',()=>{
  muted=!muted;
  $('mute').textContent=muted?'Unmute':'Mute';$('mute').setAttribute('aria-pressed',String(muted));
  if(!muted)enableSound();if(gain)gain.gain.setValueAtTime(muted?0:.13,context.currentTime);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game&&!paused&&!['round','match'].includes(game.phase)){paused=true;update();}});
$('full').hidden=typeof document.documentElement.requestFullscreen!=='function';
$('full').addEventListener('click',async()=>{
  try{
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{message('Full screen is not available in this browser.');}
});
document.addEventListener('fullscreenchange',()=>{
  $('full').textContent=document.fullscreenElement?'Exit full screen':'Full screen';
});
$('status').tabIndex=-1;update();
