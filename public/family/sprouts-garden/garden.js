'use strict';
const $=id=>document.getElementById(id);
const places=['sun','pond','trellis','sun','pond','trellis'];
const types={
 flower:{label:'Sunflower',home:'sun',icon:'✿',grow:'Sunflower opened its petals in the sunshine.',water:'Sunflower has a drink. Tap Tend to open its petals.'},
 lily:{label:'Water lily',home:'pond',icon:'❀',grow:'The lily’s leaf floats safely on the pond.',water:'The pond has fresh water. Tap Tend to set a leaf floating.'},
 bean:{label:'Bean vine',home:'trellis',icon:'❧',grow:'The bean vine is tied gently to its trellis.',water:'The bean has a drink. Tap Tend to tie it to its trellis.'}
};
const names={sun:'Sunny bed',pond:'Pond bed',trellis:'Trellis bed'};
const pics={sun:'☀',pond:'≈',trellis:'▦'};
let a=[],bed=0,seed='flower',audio,sound=false;
const cells=[];
const say=s=>{$('status').textContent=s};
function reset(){a=places.map(()=>null);bed=0;seed='flower';say('Sprout found an empty sunny bed. Choose a seed and plant it.');draw();}
function draw(){
 cells.forEach((b,i)=>{
  const t=a[i],place=places[i],step=t?(t.grown?'Grown':t.tied?'Tied to trellis':t.leaf?'Leaf floating':t.water?'Watered':'Seed planted'):'Empty';
  b.className=place;b.setAttribute('aria-pressed',String(i===bed));
  b.replaceChildren();
  const pic=document.createElement('span');pic.className='picture';pic.setAttribute('aria-hidden','true');pic.textContent=t?(t.grown?types[t.id].icon:t.water?'🌱':'•'):pics[place];
  b.append(pic,document.createTextNode(names[place]+' · '+step));
  b.setAttribute('aria-label',names[place]+' '+(i+1)+(t?', '+types[t.id].label:'')+', '+step);
 });
 const goals=Object.keys(types).map(id=>{
  const done=a.some(t=>t?.id===id&&t.grown);$('goal-'+id).classList.toggle('done',done);return done;
 });
 $('finished').hidden=!goals.every(Boolean);
 document.querySelectorAll('[data-seed]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.seed===seed)));
}
function act(verb){
 const place=places[bed],t=a[bed];
 if(verb==='plant'){
  if(t){say('Something is already planted here. Pick an empty bed or clear this one.');return;}
  const spec=types[seed];
  if(spec.home!==place){say(spec.label+' grows in the '+names[spec.home].toLowerCase()+'. Pick that bed and try again.');return;}
  a[bed]={id:seed,water:false,grown:false};say(spec.label+' seed is tucked in. '+(seed==='lily'?'Tap Tend to set a floating leaf first.':'Tap Water next.'));chime(330);
 }else if(verb==='remove'){
  if(!t){say('This bed is already empty.');return;}
  a[bed]=null;say('This bed is ready for another seed.');chime(300);
 }else{
  if(!t){say('Plant a seed here before giving it care.');return;}
  if(t.grown){say('This plant is grown. You can leave it or work on another bed.');return;}
  const spec=types[t.id];
  if(t.id==='lily'){
   if(verb==='tend'){if(t.leaf){say('The leaf already floats. Tap Water to finish.');return;}t.leaf=true;say('A little leaf floats. Tap Water to open the lily.');chime(430);}
   else if(!t.leaf){say('Tap Tend to float the lily leaf first.');return;}
   else{t.grown=true;say('The lily opens above its floating leaf.');chime(590);}
  }else if(verb==='water'){
   if(t.tied&&t.id==='bean'){t.grown=true;say('The rooted bean grows up the trellis!');chime(590);}
   else if(t.water){say('The bed is wet enough. Try Tend.');return;}
   else{t.water=true;say(spec.water);chime(430);}
  }else{
   if(!t.water){say('Give this seed water before tending it.');return;}
   if(t.id==='bean'){
    if(t.tied){say('The vine is tied. Water it once more.');return;}
    t.tied=true;say('The bean is tied to its trellis. Water it once more.');chime(480);
   }else{t.grown=true;say(spec.grow);chime(590);}
  }
 }
 draw();
}
places.forEach((place,i)=>{const b=document.createElement('button');b.type='button';b.dataset.bed=String(i);b.addEventListener('click',()=>{bed=i;say('Selected '+names[place].toLowerCase()+'.');draw();});cells.push(b);$('beds').append(b);});
Object.entries(types).forEach(([id,t])=>{const b=document.createElement('button');b.type='button';b.dataset.seed=id;b.textContent=t.label;b.addEventListener('click',()=>{seed=id;say(t.label+' needs a '+names[t.home].toLowerCase()+'.');draw();});$('seeds').append(b);});
for(const verb of ['plant','water','tend','remove'])$(verb).addEventListener('click',()=>act(verb));
$('restart').addEventListener('click',reset);
function chime(hz){if(!sound||!audio||audio.state!=='running')return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(.055,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.18);}
$('sound').addEventListener('click',async()=>{try{if(sound){sound=false;$('sound').textContent='♫ Sound off';$('sound').setAttribute('aria-pressed','false');if(audio)await audio.suspend();return}audio??=new AudioContext();await audio.resume();sound=true;$('sound').textContent='♫ Sound on';$('sound').setAttribute('aria-pressed','true');chime(440);}catch{say('Sound isn’t available. You can still play.');}});
reset();
