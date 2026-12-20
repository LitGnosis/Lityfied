import {MAP,at,start,step,powered} from './engine.mjs';
let state=start(), audio;
const $=id=>document.getElementById(id), board=$('board');
const labels={'.':'path','#':'wall','~':'water','S':'engraved sign','O':'oil flask','K':'crate','P':'pressure plate','G':'bridge','1':'moon lock one','2':'moon lock two','3':'moon lock three','M':'courier','B':'beacon','F':'ferry'};
const symbols={S:'S',O:'O',K:'K',P:'P',G:'G',1:'1',2:'2',3:'3',M:'M',B:'B',F:'F'};
for(let y=0;y<MAP.length;y++)for(let x=0;x<MAP[y].length;x++){const el=document.createElement('span');el.setAttribute('aria-hidden','true');board.append(el);}
function render(){
 for(let y=0;y<MAP.length;y++)for(let x=0;x<MAP[y].length;x++){
  const v=at(state,x,y), me=state.x===x&&state.y===y, eliminated=(v==='O'&&state.oils.includes(x+','+y))||(v==='M'&&state.rescued);
  const el=board.children[y*15+x],near=Math.abs(x-state.x)+Math.abs(y-state.y)<5;
  el.className='tile '+(me?'player':v==='#'?'wall':v==='~'?'water':near?'near':'far')+(symbols[v]&&!eliminated?' object':'');
  el.textContent=me?'✦':eliminated?'':symbols[v]||'';
 }
 $('position').textContent='Column '+(state.x+1)+', row '+(state.y+1)+' · '+labels[at(state,state.x,state.y)];
 $('stats').textContent='Light: '+state.lantern+' · Moon locks: '+state.locks.length+'/3 · Bridge: '+(powered(state)?'Open':'Closed')+' · Courier: '+(state.rescued?'Safe':'Missing');
 if(state.message)$('story').textContent=state.message;else $('story').textContent='You are on '+labels[at(state,state.x,state.y)]+'.';
 for(const el of document.querySelectorAll('[data-move],#act')) el.disabled=Boolean(state.outcome);
}
function note(freq){
 if(!audio||audio.state!=='running')return;const osc=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
 osc.type='triangle';osc.frequency.value=freq;g.gain.setValueAtTime(.065,t);g.gain.exponentialRampToValueAtTime(.001,t+.19);osc.connect(g).connect(audio.destination);osc.start(t);osc.stop(t+.2);
}
function input(action){if(state.outcome)return;const before=state;state=step(state,action);if(state.outcome)note(state.outcome==='lost'?98:523);else if(action==='interact'||before.x!==state.x||before.y!==state.y)note(action==='interact'?392:220);render();}
const keys={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',a:'left',s:'down',d:'right',e:'interact'};
document.addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey||!keys[e.key])return;e.preventDefault();input(keys[e.key]);});
document.querySelectorAll('[data-move]').forEach(b=>b.addEventListener('click',()=>input(b.dataset.move)));
$('act').addEventListener('click',()=>input('interact'));
$('reset').addEventListener('click',()=>{state=start();render();});
$('sound').addEventListener('click',async()=>{try{if(!audio)audio=new AudioContext();if($('sound').getAttribute('aria-pressed')==='true'){await audio.suspend();$('sound').textContent='Sound off';$('sound').setAttribute('aria-pressed','false');}else{await audio.resume();$('sound').textContent='Sound on';$('sound').setAttribute('aria-pressed','true');note(440);}}catch{$('sound').textContent='Sound unavailable';}});
render();
