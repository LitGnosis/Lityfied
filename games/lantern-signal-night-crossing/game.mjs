import {W,H,CHAPTERS,ENDINGS,start,act,inRefuge,radius,objective,walkable,gateOpen,litTile,names} from './engine.mjs';
const $=x=>document.getElementById(x),cv=$('world'),c=cv.getContext('2d'),size=48;
const near=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y),same=(a,b)=>near(a,b)===0,key='lityfied.lantern-night-crossing.v1';
const keys={ArrowUp:'up',ArrowLeft:'left',ArrowDown:'down',ArrowRight:'right',w:'up',a:'left',s:'down',d:'right',e:'use',f:'flash',l:'light',' ':'wait'};
const motion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const allPeople=CHAPTERS.flatMap(g=>g.people.map(o=>o.id)); 
function restore(){try{
 const p=JSON.parse(localStorage.getItem(key));
 if(Number.isInteger(p?.chapter)&&p.chapter>=1&&p.chapter<=3&&Array.isArray(p.rescued))
  return {chapter:p.chapter,rescued:[...new Set(p.rescued.filter(id=>allPeople.includes(id)))],endings:(p.endings||[]).filter(x=>x==='beacon'||x==='quiet')};
}catch{}return {chapter:1,rescued:[],endings:[]};}
const record=restore();
let s=start(record.chapter,record.rescued),mode='intro',audio=null,sound=false,seen=new Set(),pulse=0,visual={...s.p},movement='',repeat=0,compat=0;
const escaped=x=>String(x);
function save(){try{localStorage.setItem(key,JSON.stringify(record));}catch{}}
function txt(id,v){const b=$(id);if(b.textContent!==escaped(v))b.textContent=v;}
function ui(){
 const b=$('board');b.dataset.playerX=s.p.x;b.dataset.playerY=s.p.y;b.dataset.chapter=s.chapter;b.dataset.state=mode;b.dataset.turns=s.turns;
 txt('chapter',s.g.title);txt('health','Focus '+s.hp+'/5');txt('oil','Oil '+Math.ceil(s.oil)+'/75');txt('rescue','Rescued '+s.rescued.length+'/3');txt('objective',objective(s));
 txt('notice',s.message);txt('light',s.high?'Dim light':'Brighten');$('light').setAttribute('aria-pressed',s.high);
 $('pause').disabled=!['run','paused'].includes(mode);txt('pause',mode==='paused'?'Resume':'Pause');
}
const note=(title,detail,cta,tag='CROSSING')=>{txt('heading',title);txt('desc',detail);txt('start',cta);txt('tag',tag);$('veil').hidden=false;movement='';ui();};
function enter(chapter,carry){
 s=start(chapter,carry);seen.clear();visual={...s.p};movement='';pulse=0;mode='run';$('veil').hidden=true;cv.focus({preventScroll:true});ui();
}
function beep(e){if(!audio||!sound)return;const freq={rescue:620,oil:470,switch:385,hurt:125,flash:260,win:680};if(!freq[e])return;const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.frequency.value=freq[e];o.type=e==='hurt'?'triangle':'sine';g.gain.setValueAtTime(.13,t);g.gain.exponentialRampToValueAtTime(.0001,t+.17);o.connect(g);g.connect(audio.destination);o.start();o.stop(t+.19);}
function run(a){
 if(mode!=='run')return;
 act(s,a);for(const e of s.events){beep(e);if(e==='flash'&&!motion)pulse=0.8;}
 if(s.status==='crossed'){record.chapter=s.chapter+1;record.rescued=[...s.rescued];save();mode='crossed';note('The crossing opens.',s.rescued.length+' sheltered so far. Prepare for the next district.','Continue','DISTRICT CLEARED');}
 if(s.status==='lost'){mode='lost';note(ENDINGS.blown.title,ENDINGS.blown.note,'Retry district','CROSSING LOST');}
 if(s.status==='won'){
  if(!record.endings.includes(s.ending))record.endings.push(s.ending);save();mode='won';
  const info=ENDINGS[s.ending];note(info.title,info.note+' '+s.rescued.length+'/3 sheltered.','Start another crossing','ENDING');
 }
 ui();
}
function pause(){
 if(mode==='paused'){mode='run';$('veil').hidden=true;cv.focus({preventScroll:true});ui();}
 else if(mode==='run'){mode='paused';note('Paused','Nothing advances while you wait.','Resume');}
}
$('start').addEventListener('click',()=>{if(mode==='new'){record.chapter=1;record.rescued=[];save();enter(1,[]);return;}if(mode==='paused'){pause();return;}if(mode==='won'){enter(1,[]);return;}if(mode==='crossed'){enter(s.chapter+1,s.rescued);return;}enter(s.chapter,s.openingRescues);});
$('pause').addEventListener('click',pause);
$('retry').addEventListener('click',()=>enter(s.chapter,s.openingRescues));
$('reset').addEventListener('click',()=>{mode='new';note('Start a new crossing?','Your previous endings are remembered. A fresh crossing begins at the Shutter Yard.','Begin again','NEW CROSSING');});
$('sound').addEventListener('click',async()=>{if(sound)sound=false;else try{const A=window.AudioContext||window.webkitAudioContext;audio ||=new A();await audio.resume();sound=true;beep('oil');}catch{s.message='Sound unavailable. Gameplay still works.';ui();}
 txt('sound',sound?'Sound on':'Sound off');$('sound').setAttribute('aria-pressed',sound);});
function release(){movement='';repeat=0;}
window.addEventListener('blur',()=>{if(mode==='run')pause();release();});
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 const k=e.key.toLowerCase();if(k==='p'&&!e.repeat){e.preventDefault();pause();return;}
 if(e.key===' '&&e.target.matches('a,button,summary'))return;
 const a=keys[e.key]||keys[k];if(!a||mode!=='run')return;e.preventDefault();
 if(['up','down','left','right'].includes(a)){if(!e.repeat||!movement){run(a);movement=a;repeat=performance.now()+210;}}
 else if(!e.repeat)run(a);
});
document.addEventListener('keyup',e=>{if((keys[e.key]||keys[e.key.toLowerCase()])===movement)release();});
document.addEventListener('pointerdown',()=>{compat=0;},true);
document.addEventListener('click',e=>{if(e.detail&&performance.now()<compat){e.preventDefault();e.stopImmediatePropagation();compat=0;}},true);
for(const b of document.querySelectorAll('[data-key]')){
 const a=b.dataset.key;
 b.addEventListener('pointerdown',e=>{if(mode!=='run')return;e.preventDefault();b.setPointerCapture(e.pointerId);compat=performance.now()+450;run(a);if(['up','down','left','right'].includes(a)){movement=a;repeat=performance.now()+210;}});
 for(const n of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,()=>{if(n==='pointerup')compat=performance.now()+350;if(movement===a)release();});
 b.addEventListener('click',e=>{if(e.detail===0)run(a);});
}
const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h);};
function disk(x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function line(a,b,sty,w=2){c.strokeStyle=sty;c.lineWidth=w;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();}
function label(t,x,y,co='#f6ddb4',px=15){c.fillStyle=co;c.font='bold '+px+'px system-ui';c.textAlign='center';c.fillText(t,x,y);}
const center=p=>({x:p.x*size+24,y:p.y*size+24});
function item(p,type,hue){const cp=center(p),x=cp.x,y=cp.y;
 if(type==='oil'){rect(x-9,y-11,18,23,hue);rect(x-5,y-15,10,5,hue);rect(x-6,y-4,12,7,'#4c2854');}
 if(type==='person'){disk(x,y-8,6,hue);rect(x-6,y-2,12,16,hue);rect(x-12,y+2,24,4,hue);}
 if(type==='relay'){disk(x,y,13,hue);disk(x,y,9,'#3d2450');const r=(s.relays[p.id]||0)*Math.PI/2;line(cp,{x:x+Math.sin(r)*10,y:y-Math.cos(r)*10},hue,3);label(names[s.relays[p.id]||0][0],x,y+22,hue,12);}
 if(type==='pump'){c.save();c.translate(x,y);c.rotate(Math.PI/4);rect(-11,-11,22,22,hue);rect(-7,-7,14,14,'#39264d');c.restore();}
 if(type==='exit'){c.strokeStyle=hue;c.lineWidth=3;c.beginPath();c.moveTo(x-13,y+15);c.lineTo(x-13,y-2);c.quadraticCurveTo(x,y-26,x+13,y-2);c.lineTo(x+13,y+15);c.stroke();}
 if(type==='beacon'){c.fillStyle=hue;c.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,r=i%2?6:14;c[i?'lineTo':'moveTo'](x+Math.cos(a)*r,y+Math.sin(a)*r);}c.fill();}
 if(type==='shadow'){disk(x,y,15,'#150b19');disk(x-5,y-2,2.5,hue);disk(x+5,y-2,2.5,hue);rect(x-8,y+8,16,3,'#9a627f');}
}
function draw(){
 const r=radius(s),g=s.g;visual.x+=(s.p.x-visual.x)*(motion?1:.40);visual.y+=(s.p.y-visual.y)*(motion?1:.40);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const p={x,y},id=x+','+y,on=litTile(s,p);
  if(on)seen.add(id);
  const tile=g.walls[y][x],memory=seen.has(id),xx=x*size,yy=y*size;
  rect(xx,yy,size,size,!memory?'#110d1d':tile==='#'?(on?'#57416a':'#2a2038'):tile==='~'&&!walkable(s,p)?(on?'#284659':'#172737'):on?(s.chapter===2?'#384451':'#3e3454'):'#242033');
  if(memory){rect(xx,yy,size,1,on?'#8c70964a':'#715c7530');rect(xx,yy,1,size,on?'#8c70964a':'#715c7530');}
  if(tile==='#'&&memory)rect(xx+4,yy+4,size-8,3,on?'#bc849471':'#67536b4d');
  if(tile==='~'&&memory&&walkable(s,p)){for(let i=4;i<46;i+=8)rect(xx+i,yy+10,5,28,'#ad9067');}
  if(tile==='~'&&memory&&!walkable(s,p)){for(let i=8;i<43;i+=13)rect(xx+6,yy+i,29,2,on?'#83b8c279':'#50687b70');}
 }
 const lit=p=>litTile(s,p);
 for(const o of g.refuges){const p=center(o);disk(p.x,p.y,19,'#b3875977');disk(p.x,p.y,7,'#ffdc93');}
 for(const o of g.oil)if(lit(o)&&!s.picked.some(k=>same(k,o)))item(o,'oil','#ffdc91');
 for(const o of g.people)if(lit(o)&&!s.rescued.includes(o.id))item(o,'person','#b5f0dc');
 for(const o of (g.switches||[]))if(lit(o))item(o,'relay',s.relays[o.id]===o.need?'#ffe891':'#dbb0e5');
 for(const o of (g.pumps||[]))if(lit(o))item(o,'pump',s.pumps.includes(o.id)?'#e8ca8f':'#8ec7e5');
 if(g.gate&&lit(g.gate))item(g.gate,'exit',gateOpen(s)?'#ffe187':'#a58eaa');
 if(g.beacon&&lit(g.beacon))item(g.beacon,'beacon','#ffce85');
 if(g.stair&&lit(g.stair))item(g.stair,'exit','#bda5e6');
 for(const o of s.shadows)if(lit(o))item(o,'shadow',o.stun?'#c6d9ff':'#fdb5bc');
 const cp=center(visual);if(pulse>0){disk(cp.x,cp.y,120,'#f0cc9a4c');pulse-=.047;}
 disk(cp.x,cp.y,16,'#261632');disk(cp.x,cp.y-3,11,'#bfa6d0');rect(cp.x-7,cp.y-5,14,5,'#fff0b2');if(s.oil>0)disk(cp.x+12,cp.y+10,s.high?8:5,'#ffce7e');
}
function frame(t){if(movement&&mode==='run'&&t>repeat){run(movement);repeat=t+150;}draw();requestAnimationFrame(frame);}
note('The night is moving.',s.g.help,'Light the lantern','SURVIVAL');
requestAnimationFrame(frame);
