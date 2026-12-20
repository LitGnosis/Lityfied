'use strict';
const courses=[
 {name:'Cloud Meadow',goal:'Pick up a ribbon, steer around the rocks, then land at the little flag.',map:['...#..L','.#.#...','S..R...','..##.#.','.......'],need:1},
 {name:'Breezy Lane',goal:'Pick up two ribbons. Try the wind arrows that carry the balloon a little farther.',map:['..#..L.','.R.#...','S.>....','.#..R#.','.......'],need:2},
 {name:'Ribbon Gate',goal:'Pick up the first ribbon to open the gate. Carry both ribbons to the flag.',map:['R..#..L','..##...','S..G...','.##.#R.','...#...'],need:2},
];
const $=id=>document.getElementById(id), ck=(x,y)=>x+','+y;
const directions={left:[-1,0],up:[0,-1],down:[0,1],right:[1,0]};
const names={'#':'rock','.':'open sky','S':'launch pad','L':'landing flag','R':'ribbon','G':'ribbon gate','>':'east wind'};
const kinds={'#':'rock','L':'landing','R':'ribbon','>':'wind','G':'gate'};
const glyph={'#':'▲','L':'⚑','R':'✦','>':'⇢','G':'▦'};
const icon=document.createElement('img');icon.src='balloon.svg';icon.alt='';
let index=0,xy=[],picked=new Set(),won=false,audio,sound=false;
const cells=[];
const say=text=>{$('notice').textContent=text};
const tile=(x,y)=>courses[index].map[y]?.[x]??'#';
function start(i){
 index=i;xy=[0,2];picked=new Set();won=false;
 $('course').textContent=courses[i].name;$('goal').textContent=courses[i].goal;
 say('Breathe is ready. Steer one square at a time.');paint();
}
function can(x,y){const t=tile(x,y);return t!=='#'&&(t!=='G'||picked.size>=1);}
function go(x,y){
 if(won){say('You landed! Try a new course or fly this one again.');return;}
 const t=tile(x,y);if(!can(x,y)){say(t==='G'?'Pick up the first ribbon to open this gate.':'That way is blocked. Try another direction.');return;}
 xy=[x,y];let line='Breathe is floating.';
 if(t==='>'&&can(x+1,y)){xy=[x+1,y];line='The wind gave Breathe a gentle push!';}
 const key=ck(...xy), where=tile(...xy);
 if(where==='R'&&!picked.has(key)){picked.add(key);line='You picked up a ribbon.'+(index===2&&picked.size===1?' The gate is open!':'');beep(510);}
 else if(where==='L'){
  if(picked.size<courses[index].need)line='Visit the ribbons first, then come back to the flag.';
  else{won=true;line='You landed with all your ribbons!';beep(650);}
 }else beep(320);
 say(line);paint();
}
function move(d){const [dx,dy]=directions[d];go(xy[0]+dx,xy[1]+dy);}
function paint(){
 cells.forEach(b=>{
  const x=Number(b.dataset.x),y=Number(b.dataset.y),t=tile(x,y),here=x===xy[0]&&y===xy[1],used=t==='R'&&picked.has(ck(x,y));
  b.className=(used?'':kinds[t]||'')+(here?' pilot':'');
  b.setAttribute('aria-current',here?'location':'false');
  b.setAttribute('aria-label',(here?'Breathe at ':'')+(used?'open sky':names[t])+(t==='G'?(picked.size?' open':' closed'):'')+', row '+(y+1)+', column '+(x+1));
  if(here){if(icon.parentElement!==b)b.replaceChildren(icon);}else b.textContent=used?'':t==='G'&&picked.size?'═':glyph[t]||'';
 });
 document.querySelectorAll('[data-course]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.course)===index)));
 $('ribbons').textContent='Ribbons: '+picked.size+' of '+courses[index].need+'.';
 $('next').hidden=!won||index===courses.length-1;
}
for(let y=0;y<5;y++)for(let x=0;x<7;x++){
 const b=document.createElement('button');b.type='button';b.dataset.x=x;b.dataset.y=y;
 b.addEventListener('click',()=>{const d=Math.abs(x-xy[0])+Math.abs(y-xy[1]);if(d===1)go(x,y);else say('Pick a square next to Breathe to steer there.');});
 cells.push(b);$('sky').append(b);
}
courses.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.dataset.course=String(i);b.textContent=c.name;b.addEventListener('click',()=>start(i));$('courses').append(b);});
document.querySelectorAll('[data-dir]').forEach(b=>b.addEventListener('click',()=>move(b.dataset.dir)));
document.addEventListener('keydown',e=>{const d={ArrowLeft:'left',ArrowUp:'up',ArrowDown:'down',ArrowRight:'right'}[e.key];if(d&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.repeat){e.preventDefault();move(d);}});
$('restart').addEventListener('click',()=>start(index));$('next').addEventListener('click',()=>{start(index+1);$('sky').querySelector('[aria-current=location]').focus();});
function beep(hz){if(!sound||!audio||audio.state!=='running')return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(.055,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.18);}
$('sound').addEventListener('click',async()=>{try{if(sound){sound=false;$('sound').textContent='♫ Sound off';$('sound').setAttribute('aria-pressed','false');if(audio)await audio.suspend();return;}audio??=new AudioContext();await audio.resume();sound=true;$('sound').textContent='♫ Sound on';$('sound').setAttribute('aria-pressed','true');beep(440);}catch{say('Sound isn’t available. You can still play.');}});
start(0);
