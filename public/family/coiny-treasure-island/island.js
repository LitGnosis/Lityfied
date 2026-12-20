'use strict';
const world=['~~~~~~~','~BBPGG~','~BBPGG~','~BBPGG~','~HHHHH~','~~~~~~~'];
const starting=[['1,1','shell'],['2,3','shell'],['4,1','gem'],['5,2','gem'],['4,3','gem']];
const pointNames={B:'Shell Bay',G:'Gem Grove',P:'Palm Path',H:'Harbor','~':'sea'};
const terrainClass={B:'bay',G:'grove',P:'path',H:'harbor','~':'sea'};
const glyph={shell:'◒',gem:'◆'};
const dir={left:[-1,0],up:[0,-1],down:[0,1],right:[1,0]};
const $=id=>document.getElementById(id), k=(x,y)=>x+','+y, chestK='3,4';
let c,loose,bag,chest,solved,audio,sound=false;
const cells=[], playerIcon=document.createElement('img');
playerIcon.alt='';playerIcon.src='coin.svg';
const msg=text=>{$('msg').textContent=text};
function reset(){c=[3,4];loose=new Map(starting);bag=[];chest=[];solved=false;msg('This is Coiny. Walk up the sandy path to explore.');render();}
function field(x,y){return world[y]?.[x]??'~'}
function place(x,y){
 if(field(x,y)==='~'){msg('That’s the sea. Let’s stay on the island.');return}
 c=[x,y];const here=k(x,y),t=loose.get(here);
 msg(t?'Coiny found a '+t+'. Pick it up!':here===chestK?'This is the harbor chest. Drop off treasure here.':'Coiny is exploring '+pointNames[field(x,y)]+'.');
 beep(320);render();
}
function move(name){const [dx,dy]=dir[name];place(c[0]+dx,c[1]+dy);}
function use(){
 const id=k(...c), found=loose.get(id);
 if(found){bag.push(found);loose.delete(id);msg('Coiny picked up a '+found+'. Take it to the harbor chest.');beep(found==='shell'?440:520);}
 else if(id===chestK&&bag.length){const item=bag.shift();chest.push(item);msg('One '+item+' went into the chest.'+(bag.length?' Drop off another when you’re ready.':''));
   if(chest.length===5)msg('All the treasure is in the chest. Touch a number to count it.');beep(440);}
 else msg(id===chestK?'The satchel is empty. Look around the island for more treasure.':'Find a shell or gem to pick up, or go to the harbor chest.');
 render();
}
function guess(n){
 if(chest.length!==5||solved)return;
 if(n!==chest.length){msg('Not quite. The chest shows each piece. Point to each one, then try again.');return}
 solved=true;msg('That’s right. Two shells and three gems make five pieces of treasure.');beep(659);render();
}
function art(items){return items.length?items.map(x=>glyph[x]).join('  '):'Empty';}
function words(items){const shells=items.filter(x=>x==='shell').length;return (shells+' shells and '+(items.length-shells)+' gems');}
function render(){
 for(const cell of cells){
  const x=Number(cell.dataset.x),y=Number(cell.dataset.y),id=k(x,y),here=id===k(...c),t=loose.get(id);
  const terrain=field(x,y);
  cell.className=terrainClass[terrain]+(here?' coiny':'');
  cell.setAttribute('aria-label',(here?'Coiny at ':'')+(id===chestK?'the harbor chest':t?t+' in '+pointNames[terrain]:pointNames[terrain])+', row '+(y+1)+', column '+(x+1));
  cell.setAttribute('aria-current',here?'location':'false');
  if(here){if(playerIcon.parentElement!==cell)cell.replaceChildren(playerIcon);}
  else cell.textContent=t?glyph[t]:id===chestK?'▣':terrain==='G'?'❧':terrain==='B'?'·':'';
 }
 const atChest=k(...c)===chestK;
 $('place').textContent='Coiny is in '+pointNames[field(...c)]+'.';
 $('tool').textContent=atChest?'Drop off one':'Pick up';
 $('bag').textContent=art(bag);$('bag').setAttribute('aria-label',words(bag));
 $('chest-art').textContent=art(chest);$('chest-art').setAttribute('aria-label',words(chest));
 $('count').hidden=chest.length!==5||solved;
 $('win').hidden=!solved;
}
for(let y=0;y<world.length;y++)for(let x=0;x<world[y].length;x++){
 const cell=document.createElement('button');cell.type='button';cell.dataset.x=x;cell.dataset.y=y;
 cell.addEventListener('click',()=>{const d=Math.abs(x-c[0])+Math.abs(y-c[1]);if(d===1)place(x,y);else if(d===0)use();else msg('Tap a square next to Coiny to move there.');});
 cells.push(cell);$('island').append(cell);
}
for(let n=1;n<=6;n++){const b=document.createElement('button');b.type='button';b.textContent=n;b.addEventListener('click',()=>guess(n));$('answers').append(b);}
$('tool').addEventListener('click',use);$('restart').addEventListener('click',reset);
document.querySelectorAll('[data-move]').forEach(b=>b.addEventListener('click',()=>move(b.dataset.move)));
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;const m={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}[e.key];if(m){e.preventDefault();move(m);}if(e.code==='Space'&&e.target.tagName!=='BUTTON'&&e.target.tagName!=='SUMMARY'){e.preventDefault();use();}});
function beep(f){if(!sound||!audio||audio.state!=='running')return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(.06,t);g.gain.exponentialRampToValueAtTime(.001,t+.22);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.22);}
$('sound').addEventListener('click',async()=>{try{if(sound){sound=false;$('sound').textContent='♫ Sound off';$('sound').setAttribute('aria-pressed','false');if(audio)await audio.suspend();return}audio??=new AudioContext();await audio.resume();sound=true;$('sound').textContent='♫ Sound on';$('sound').setAttribute('aria-pressed','true');beep(440);}catch{msg('Sound isn’t available. You can still play.');}});
reset();
