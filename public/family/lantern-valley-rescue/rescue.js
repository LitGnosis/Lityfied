'use strict';
const maps=[
 {name:'Sprout’s Footbridge',friend:'Sprout',hold:'lit',go:'bubbles',task:'Lit holds the plate. Bubbles crosses, taps the post to hold the bridge open, then guides Sprout home.',data:['...#...','..P#T..','...G.FH','...#...','...#...']},
 {name:'Breathe’s River Path',friend:'Breathe',hold:'bubbles',go:'lit',task:'Bubbles holds the lower plate. Lit crosses and lights the lantern post. Find Breathe around the bend, then come home together.',data:['...#H.F','...#.#.','...G...','..P#T..','...#...']},
 {name:'Coiny’s Lantern Court',friend:'Coiny',hold:'lit',go:'bubbles',task:'Lit holds the plate. Bubbles crosses to find Coiny, then carries Coiny’s key to the post. Both helpers can now go home.',data:['...#F.H','..P#.#.','...G...','...#.T.','...#...'],needsFriend:true}
];
const $=id=>document.getElementById(id), key=(x,y)=>x+','+y;
const labels={lit:'Lit',bubbles:'Bubbles'};
const dir={left:[-1,0],up:[0,-1],down:[0,1],right:[1,0]};
const names={'#':'trees','.':'path',P:'pressure plate',G:'crossing',T:'post',F:'friend',H:'home'};
const kinds={'#':'wall',P:'plate',G:'cross',T:'lever',F:'friend',H:'home'};
const symbols={'#':'▲',P:'▣',G:'▦',T:'✦',F:'♥',H:'⚑'};
const cells=[];
let index=0,who='lit',pos={},released=false,guide=null,done=false,audio,sound=false;
const tell=t=>{$('notice').textContent=t};
const tile=(x,y)=>maps[index].data[y]?.[x]??'#';
const open=()=>released||tile(...pos[maps[index].hold])==='P';
function begin(i){
 index=i;who=maps[i].hold;pos={lit:[1,2],bubbles:[1,3]};released=false;guide=null;done=false;
 $('map-name').textContent=maps[i].name;$('goal').textContent=maps[i].task;
 tell('Choose who should move first. No need to hurry.');draw();
}
function move(x,y){
 if(done){tell('Everyone is home. Try another rescue or start again.');return;}
 const cfg=maps[index],where=tile(x,y);
 if(where==='#'){tell('Trees are in the way. Try a different path.');return;}
 if(where==='G'&&!open()){tell(labels[cfg.hold]+' must hold the plate to open the crossing.');return;}
 pos[who]=[x,y];let msg=labels[who]+' moves along the path.';
 if(where==='P'){msg=who===cfg.hold?'The crossing opens while '+labels[who]+' stays here.':labels[cfg.hold]+' can open the crossing by standing here.';}
 if(where==='F'&&!guide){
  if(who===cfg.go){guide=who;msg=cfg.friend+' joins '+labels[who]+'. Lead your friend to the home flag!';}
  else msg=labels[cfg.go]+' can guide '+cfg.friend+' from here.';
 }
 if(where==='T'&&!released){
  if(who!==cfg.go)msg=labels[cfg.go]+' can use this post.';
  else if(cfg.needsFriend&&!guide)msg='Find Coiny and bring the key to this post first.';
  else{released=true;msg='The crossing is held open. Both helpers can go home now!';}
 }
 if(tile(...pos.lit)==='H'&&tile(...pos.bubbles)==='H'&&guide&&released){done=true;msg=cfg.friend+', Lit and Bubbles are all safely home!';}
 tell(msg);beep(done?640:340);draw();
}
function draw(){
 const cfg=maps[index];
 cells.forEach(b=>{
  const x=Number(b.dataset.x),y=Number(b.dataset.y),k=key(x,y),t=tile(x,y),at=Object.keys(pos).filter(role=>key(...pos[role])===k);
  b.className=(kinds[t]||'')+(at.length?' helper':'')+(at.includes(who)?' active':'');
  b.textContent=at.length?at.map(a=>a==='lit'?'★':'○').join('')+(guide&&at.includes(guide)?'♥':''):t==='G'&&open()?'═':t==='F'&&guide?'':symbols[t]||'';
  b.setAttribute('aria-label',(at.length?at.map(a=>labels[a]).join(' and ')+' at ':'')+(t==='F'?cfg.friend:t==='G'?(open()?'open crossing':'closed crossing'):names[t])+', row '+(y+1)+', column '+(x+1));
  b.setAttribute('aria-current',at.includes(who)?'location':'false');
 });
 for(const b of document.querySelectorAll('[data-role]'))b.setAttribute('aria-pressed',String(b.dataset.role===who));
 for(const b of document.querySelectorAll('[data-map]'))b.setAttribute('aria-pressed',String(Number(b.dataset.map)===index));
 $('team').textContent=labels[who]+' is moving. Crossing '+(open()?'open':'closed')+'. '+(guide?cfg.friend+' is with '+labels[guide]+'.':cfg.friend+' is waiting.');
 $('next').hidden=!(done&&index<maps.length-1);
}
function steer(d){const [dx,dy]=dir[d], [x,y]=pos[who];move(x+dx,y+dy);}
function swap(a){who=a;tell('Now move '+labels[who]+'.');draw();}
for(let y=0;y<5;y++)for(let x=0;x<7;x++){
 const b=document.createElement('button');b.type='button';b.dataset.x=x;b.dataset.y=y;
 b.addEventListener('click',()=>{const [px,py]=pos[who];if(Math.abs(px-x)+Math.abs(py-y)===1)move(x,y);else tell('Tap a square next to '+labels[who]+' to move.');});
 cells.push(b);$('map').append(b);
}
maps.forEach((m,i)=>{const b=document.createElement('button');b.type='button';b.dataset.map=String(i);b.textContent=m.name;b.addEventListener('click',()=>begin(i));$('maps').append(b);});
document.querySelectorAll('[data-role]').forEach(b=>b.addEventListener('click',()=>swap(b.dataset.role)));
document.querySelectorAll('[data-dir]').forEach(b=>b.addEventListener('click',()=>steer(b.dataset.dir)));
document.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;const d={ArrowLeft:'left',ArrowUp:'up',ArrowDown:'down',ArrowRight:'right'}[e.key];if(d){e.preventDefault();steer(d);}else if(e.key==='1'||e.key==='2'){e.preventDefault();swap(e.key==='1'?'lit':'bubbles');}});
$('restart').addEventListener('click',()=>begin(index));$('next').addEventListener('click',()=>{begin(index+1);$('map').querySelector('[aria-current=location]').focus();});
function beep(hz){if(!sound||!audio||audio.state!=='running')return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(.056,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.18);}
$('sound').addEventListener('click',async()=>{try{if(sound){sound=false;$('sound').textContent='♫ Sound off';$('sound').setAttribute('aria-pressed','false');if(audio)await audio.suspend();return;}audio??=new AudioContext();await audio.resume();sound=true;$('sound').textContent='♫ Sound on';$('sound').setAttribute('aria-pressed','true');beep(440);}catch{tell('Sound isn’t available. You can still play.');}});
begin(0);
