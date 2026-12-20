'use strict';
const levels=[
 {name:'Pond Shapes',rule:'Find two bubbles with the same shape.',size:2,mode:'shape',tiles:[['shell','◒','a'],['star','✦','b'],['leaf','❧','c'],['heart','♥','d'],['star','✦','a'],['heart','♥','c'],['shell','◒','d'],['leaf','❧','b']]},
 {name:'Cloud Patterns',rule:'Find two bubbles with the same little pattern, not the big picture.',size:2,mode:'pattern',tiles:[['dot','☀','a','••'],['stripe','☁','c','≋'],['ring','♥','b','○'],['stripe','✦','b','≋'],['dot','❧','d','••'],['cross','◒','c','×'],['ring','☁','a','○'],['cross','☀','d','×']]},
 {name:'Garden Groups',rule:'Pick three bubbles with the same picture.',size:3,mode:'shape',tiles:[['heart','♥','b'],['flower','✿','c'],['leaf','❧','d'],['star','✦','a'],['star','✦','d'],['heart','♥','c'],['flower','✿','a'],['leaf','❧','b'],['leaf','❧','a'],['star','✦','b'],['heart','♥','d'],['flower','✿','c']]}
];
const $=id=>document.getElementById(id);
let index=0,picked=[],out=new Set(),cells=[],audio,sound=false;
const say=s=>{$('message').textContent=s};
function load(i){
 index=i;picked=[];out=new Set();cells=[];
 const l=levels[index];$('level-name').textContent=l.name;$('rule').textContent=l.rule;
 for(let j=0;j<l.tiles.length;j++){
  const tile=document.createElement('button');tile.type='button';tile.dataset.tile=String(j);tile.addEventListener('click',()=>choose(j));cells.push(tile);
 }
 $('board').replaceChildren(...cells);say('Pick a bubble to begin.');render();
}
function render(){
 const l=levels[index];
 cells.forEach((t,j)=>{
  const [group,icon,color,mark]=l.tiles[j];const popped=out.has(j);
  t.className='bubble color-'+color+(picked.includes(j)?' chosen':'')+(popped?' popped':'');
  t.textContent=popped?'✓':icon;
  if(mark&&!popped){const s=document.createElement('span');s.className='mark';s.textContent=mark;t.append(s);}
  t.setAttribute('aria-label',popped?'Popped bubble':group+' '+l.mode+' bubble');t.setAttribute('aria-pressed',String(picked.includes(j)));
  t.setAttribute('aria-disabled',String(popped));
 });
 document.querySelectorAll('[data-level]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.level)===index)));
 const remaining=l.tiles.length-out.size;
 $('progress').textContent=remaining?remaining+' bubbles to match.':'All bubbles matched!';
 $('next').hidden=remaining!==0||index===levels.length-1;
 $('clear').disabled=picked.length===0;
}
function choose(j){
 if(out.has(j))return;
 const l=levels[index];
 if(picked.includes(j)){picked=picked.filter(x=>x!==j);say('Pick another bubble when you’re ready.');return render();}
 picked.push(j);
 if(picked.length===l.size){
  if(picked.every(x=>l.tiles[x][0]===l.tiles[j][0])){
   picked.forEach(x=>out.add(x));beep(560);
   say(out.size===l.tiles.length?'You matched every bubble! Play again or try another board.':'Pop! Look for another matching group.');
  }else{say('Those don’t match. Look at the rule and try another group.');beep(310);}
  picked=[];
 }else{say('Pick '+(l.size-picked.length===1?'one more':(l.size-picked.length)+' more')+' to make a group.');beep(400);}
 render();
}
function beep(hz){if(!sound||!audio||audio.state!=='running')return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(.06,t);g.gain.exponentialRampToValueAtTime(.001,t+.17);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.17);}
levels.forEach((level,i)=>{const b=document.createElement('button');b.type='button';b.dataset.level=String(i);b.textContent=level.name;b.addEventListener('click',()=>load(i));$('levels').append(b);});
$('board').addEventListener('keydown',e=>{
 const offsets={ArrowLeft:-1,ArrowRight:1,ArrowUp:-4,ArrowDown:4};if(!(e.key in offsets)||!e.target.matches('[data-tile]'))return;
 e.preventDefault();const j=Number(e.target.dataset.tile)+offsets[e.key];if(cells[j])cells[j].focus();
});
$('clear').addEventListener('click',()=>{picked=[];say('Picks cleared. Try any bubbles.');render();});
$('restart').addEventListener('click',()=>load(index));
$('next').addEventListener('click',()=>{load(index+1);cells[0].focus();});
$('sound').addEventListener('click',async()=>{try{if(sound){sound=false;$('sound').textContent='♫ Sound off';$('sound').setAttribute('aria-pressed','false');if(audio)await audio.suspend();return}audio??=new AudioContext();await audio.resume();sound=true;$('sound').textContent='♫ Sound on';$('sound').setAttribute('aria-pressed','true');beep(440);}catch{say('Sound isn’t available. You can still play.');}});
load(0);
