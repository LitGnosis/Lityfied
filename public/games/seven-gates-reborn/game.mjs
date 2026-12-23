import {W,H,STAGES,SHOP,EMPTY,start,step,platforms,open,wallet,upgrade,bossOpen,watchLight} from './engine.mjs';
const $=s=>document.getElementById(s), node=(t,v)=>Object.assign(document.createElement(t),v), storeKey='lityfied.seven-gates-reborn.v1';
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas=$('view'), c=canvas.getContext('2d'), keys={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump',f:'attack',e:'use'};
const tones={jump:310,coin:540,strike:196,hurt:130,switch:420,win:610};
const theme=[['#22153d','#8e4c6f','#efad79'],['#171337','#524d91','#f5cc85'],['#2a112a','#8d365d','#ffc094'],['#0c2532','#268395','#d3efb8'],['#142042','#5150a1','#d2b8ff'],['#132034','#766795','#f4cf81'],['#291024','#9d375d','#ffe085']];
function read(){try{const d=JSON.parse(localStorage.getItem(storeKey));if(Number.isInteger(d?.completed)&&d.completed>=0&&d.completed<=7&&Array.isArray(d.collected)&&d.upgrades){
 const ids=STAGES.flatMap(g=>g.coins.map(o=>o.id));
 return {completed:d.completed,collected:[...new Set(d.collected.filter(i=>ids.includes(i)))],upgrades:Object.fromEntries(Object.keys(SHOP).map(k=>[k,d.upgrades[k]===1?1:0]))};
}}catch{}return structuredClone(EMPTY);}
const progress=read(), held={}, pulse={};
let s=start(Math.min(7,progress.completed+1),progress),playing=false,mode='intro',audio=null,sound=false,particles=[],clock=0,last=0;
const txt=(id,value)=>{const n=$(id);if(n.textContent!==String(value))n.textContent=value};
function beep(k){if(!sound||!audio||!tones[k])return;const n=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
 n.frequency.value=tones[k];n.type=k==='hurt'?'triangle':'sine';
 g.gain.setValueAtTime(.11,t);g.gain.exponentialRampToValueAtTime(.0001,t+.16);n.connect(g);g.connect(audio.destination);n.start(t);n.stop(t+.17);}
function persist(){try{localStorage.setItem(storeKey,JSON.stringify(progress));window.LityfiedAdultPlayTotals?.record('saves');txt('save-state','Saved locally · '+progress.completed+' / 7 gates cleared');return true;}catch{txt('save-state','Storage unavailable · progress cannot survive a reload');return false;}}
function input(k,v){held[k]=v;if(v)pulse[k]=true;}
function release(){for(const k of Object.keys(held))held[k]=false;for(const k of Object.keys(pulse))pulse[k]=false;for(const b of document.querySelectorAll('[data-input]'))b.setAttribute('aria-pressed','false');}
function ui(){
 txt('chapter','Gate '+s.level+' · '+s.gate.mechanic);txt('health',s.p.hp+' '+(s.p.hp===1?'heart':'hearts'));
 txt('shards',wallet(progress)+' shards');txt('notice',s.notice);
 $('boss').hidden=!s.boss; if(s.boss)txt('boss','Architect: '+s.boss.hp+' / 9 · Phase '+s.boss.phase);
 $('stage').dataset.gate=s.level;$('stage').dataset.state=playing?'playing':mode;
 $('stage').dataset.route=s.route;$('stage').dataset.playerX=Math.round(s.p.x);
 $('pause').disabled=mode!=='playing'&&mode!=='paused';
 txt('pause',mode==='paused'?'Resume':'Pause');
}
function shelf(){
 $('map').replaceChildren();
 STAGES.forEach((l,i)=>{const b=node('button',{textContent:i+1,disabled:i+1>Math.min(7,progress.completed+1),type:'button'});
  b.setAttribute('aria-label','Gate '+(i+1)+': '+l.name);if(s.level===i+1)b.setAttribute('aria-current','step');
  b.addEventListener('click',()=>begin(i+1));$('map').append(b);});
 txt('stage-help',progress.completed+' / 7 cleared · '+s.gate.name);
 $('shop').replaceChildren();
 for(const [k,v] of Object.entries(SHOP)){
  const on=progress.upgrades[k];const b=node('button',{textContent:v.label+(on?' ✓':' · '+v.cost),title:v.detail,type:'button',disabled:!!on||wallet(progress)<v.cost});
  b.addEventListener('click',()=>{if(upgrade(progress,k)){if(k==='ward')s.p.hp++;s.notice=v.detail+'.';persist();shelf();ui();}});
  $('shop').append(b);
 }
}
function panel(tag,title,copy,cta){
 playing=false; release();
 txt('result-tag',tag);txt('result-title',title);txt('result-copy',copy);txt('play',cta);
 $('overlay').hidden=false;ui();
}
function begin(level){
 window.LityfiedAdultPlayTotals?.record('starts');s=start(level,progress);particles=[];playing=true;mode='playing';clock=0;last=performance.now();release();
 $('overlay').hidden=true;canvas.focus({preventScroll:true});shelf();ui();
}
function pause(){
 if(mode==='paused'){playing=true;mode='playing';$('overlay').hidden=true;canvas.focus({preventScroll:true});clock=0;last=performance.now();ui();}
 else if(playing){mode='paused';panel('PAUSED',s.gate.name,'Take a breath. Your place is held.','Resume');}
}
$('play').addEventListener('click',()=>{if(mode==='paused'){pause();return;}begin(mode==='won'&&s.level<7?s.level+1:s.level);});
$('pause').addEventListener('click',pause);
$('restart').addEventListener('click',()=>begin(s.level));
$('sound').addEventListener('click',async()=>{if(sound)sound=false;else try{const AC=window.AudioContext||window.webkitAudioContext;audio ||=new AC();await audio.resume();sound=true;beep('coin');}catch{s.notice='Sound is unavailable. You can still play.';}
 $('sound').setAttribute('aria-pressed',sound);txt('sound',sound?'Sound on':'Sound off');ui();});
$('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.fullscreenEnabled)await document.querySelector('main').requestFullscreen();else throw Error();}catch{s.notice='Full screen is not available in this browser.';ui();}});
document.addEventListener('fullscreenchange',()=>txt('fullscreen',document.fullscreenElement?'Exit full screen':'Full screen'));
document.addEventListener('keydown',e=>{
 if(e.target.matches('button,summary,a')&&(e.key===' '||e.key==='Enter'))return;
 if(e.key.toLowerCase()==='p'&&!e.repeat){e.preventDefault();pause();return;}
 const k=keys[e.key]||keys[e.key.toLowerCase()];if(!k||!playing)return;
 e.preventDefault();if(!e.repeat)input(k,true);
});
document.addEventListener('keyup',e=>{const k=keys[e.key]||keys[e.key.toLowerCase()];if(k)input(k,false);});
window.addEventListener('blur',()=>{release();if(playing)pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){release();if(playing)pause();}});
$('reset-progress').addEventListener('click',()=>{if(!confirm('Erase all unlocked gates, shards and upgrades on this browser?'))return;Object.assign(progress,structuredClone(EMPTY));persist();begin(1);});
for(const b of document.querySelectorAll('[data-input]')){
 const k=b.dataset.input;
 b.addEventListener('pointerdown',e=>{e.preventDefault();if(!playing)return;b.setPointerCapture(e.pointerId);input(k,true);b.setAttribute('aria-pressed','true');});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,()=>{input(k,false);b.setAttribute('aria-pressed','false');});
 b.addEventListener('click',e=>{if(e.detail===0&&playing)pulse[k]=true;});
}
function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h);}
function path(points,color,line=false){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(line){c.strokeStyle=color;c.lineWidth=1.5;c.stroke();}else{c.closePath();c.fillStyle=color;c.fill();}}
function disk(x,y,r,col){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();}
function label(t,x,y,col='#fff0ca',sz=18){c.font='600 '+sz+'px system-ui';c.fillStyle=col;c.fillText(t,x,y);}
function diamond(x,y,r,col){path([[x,y-r],[x+r*.65,y],[x,y+r],[x-r*.65,y]],col);}
function portal(x,y,on){
 c.strokeStyle=on?'#ffd98d':'#816285';c.lineWidth=4;c.beginPath();c.moveTo(x-27,y);c.lineTo(x-27,y-45);c.quadraticCurveTo(x-25,y-70,x,y-79);c.quadraticCurveTo(x+25,y-70,x+27,y-45);c.lineTo(x+27,y);c.stroke();
 rect(x-19,y-45,38,45,on?'#c7925b66':'#2a192b');diamond(x,y-43,12,on?'#ffe093':'#847284');
}
function actor(p,t){
 if(p.inv>0&&Math.floor(t/4)%2)return;
 const x=p.x+14,y=p.y,f=p.d,wave=p.vx&&!reduced?Math.sin(t*.23)*5:0;
 path([[x-10,y+16],[x+8,y+15],[x+14-f*4,y+39],[x-14-f*7,y+39]],'#452e67');
 path([[x-9,y+15],[x+9,y+15],[x+9,y+30],[x-7,y+30]],'#dac480');
 path([[x-8,y+30],[x-1,y+30],[x-3+wave,y+42],[x-9+wave,y+42]],'#20182e');
 path([[x+2,y+30],[x+10,y+30],[x+9-wave,y+42],[x+4-wave,y+42]],'#231830');
 disk(x,y+8,9,'#8c759e');rect(x+f*2-4,y+7,8,3,'#faffd4');
 if(s.attack>0){c.beginPath();c.ellipse(x+p.d*28,y+20,22,16,0,p.d>0?-1.2:1.9,p.d>0?1.2:4.2);c.strokeStyle='#ffe6a1';c.lineWidth=3;c.stroke();}
}
function world(){
 const [a,b,g]=theme[s.level-1],tick=s.tick;let bg=c.createLinearGradient(0,0,0,H);
 bg.addColorStop(0,a);bg.addColorStop(1,b);rect(0,0,W,H,bg);
 disk(781,110,73,g);disk(796,98,62,a);
 for(let i=0;i<53;i++){const x=(i*191.7)%960,y=(i*i*13.8)%250;disk(x,y,i%3?1.1:2,'#fff1cc70');}
 for(let j=0;j<3;j++){
  const list=[[0,430]];
  for(let x=0;x<=W+90;x+=80)list.push([x,287+j*40+Math.cos(x*.013+j)*46+Math.sin(x*.026)*24]);
  list.push([W,460]);path(list,['#3b275d','#392242','#281931'][j]);
 }
 const fog=c.createLinearGradient(0,390,0,H);fog.addColorStop(0,'#2b173b00');fog.addColorStop(1,'#0e0b1b');
 if(s.gate.water){
  path([[0,452],[180,457],[325,452],[590,458],[820,452],[960,455],[960,500],[0,500]],'#185769');
  for(let x=0;x<960;x+=36){const y=464+5*Math.sin(x*.084+tick*.045);path([[x,y],[x+23,y]],'#66b7bd',true);}
 }else rect(0,390,W,110,fog);
 for(const p of platforms(s)){
  rect(p.x,p.y,p.w,p.h,'#312239');rect(p.x,p.y,p.w,4,g);
  for(let x=p.x+14;x<p.x+p.w-6;x+=25)path([[x,p.y+7],[x+6,p.y+11],[x+2,p.y+15]],'#8a678277',true);
 }
 if(s.gate.relays){
  label('SUN    •    MIRROR    •    LANTERN',320,160,g,24);
  for(const o of s.gate.relays){const glow=s.gate.order.indexOf(o.label)<s.relay;rect(o.x-6,390,12,30,'#44294f');disk(o.x,386,9,glow?'#ffe899':'#a792cd'); label(o.label,o.x-24,359,'#f8dae5',17);}
 }
 for(const [i,o] of (s.gate.valves||[]).entries()){
  const on=s.flags.includes('v'+i);rect(o.x-4,394,8,26,'#76536f');disk(o.x,388,12,on?g:'#7dc4d2');label('Valve',o.x-23,366,'#e1ffea',16);
 }
 if(s.gate.upper){rect(161,274,11,146,'#84679a');label('Upper Walk lift',112,231,g,17);label('Lower Walk',450,401,'#f6dba5',18);}
 if(s.gate.watch){const b=watchLight(s);path([[b.x,45],[b.x-23,420],[b.x+23,420]],b.active?'#f79b7e76':'#bd9ef128');label(b.active?'WATCHLIGHT':'DARK WINDOW',770,230,g,19);}
 for(const o of [...s.gate.coins,...(s.gate.sigils||[])]){
  if(s.flags.includes(o.id))continue;const y=o.y+(reduced?0:Math.sin((tick+o.x)*.08)*4);
  diamond(o.x,y,s.gate.coins.includes(o)?10:16,s.gate.coins.includes(o)?'#f9cd77':'#9dfcf6');disk(o.x,y,2,'#fff');
 }
 for(const e of s.enemies)if(e.hp>0){
  const col=e.stun>0?'#ffbbb1':'#986391';
  path([[e.x,e.y+38],[e.x+2,e.y+12],[e.x+15,e.y],[e.x+28,e.y+12],[e.x+30,e.y+38]],col);
  rect(e.x+8,e.y+14,6,3,'#ffd9e3');rect(e.x+18,e.y+14,6,3,'#ffd9e3');rect(e.x,e.y-6,e.hp*9,3,'#eab293');
 }
 if(s.boss?.hp>0){const k=s.boss,on=bossOpen(k),x=k.x,y=k.y;
  path([[x-17,y+80],[x+6,y+22],[x+28,y],[x+53,y+22],[x+75,y+80]],on?'#d5a770':'#864a83');
  disk(x+29,y+26,14,on?'#fff4a2':'#342137');rect(x+22,y+24,14,4,on?'#f19b79':'#ffbde0');
  if(!on){c.strokeStyle='#ab7be0';c.lineWidth=2;c.beginPath();c.ellipse(x+29,y+42,43,48,0,0,Math.PI*2);c.stroke();}
  if(!on&&k.phase>1&&k.t%2.6<.18)rect(x-(k.phase===3?155:80),399,k.phase===3?370:205,21,'#f4738c82');
  rect(x,y-14,k.hp*7,5,'#fcbc76');
 }
 portal(904,420,open(s));actor(s.p,tick);
 particles=particles.filter(p=>p.life>0);for(const p of particles){disk(p.x,p.y,3*p.life,p.color);if(playing){p.x+=p.vx;p.y+=p.vy;p.vy+=.09;p.life-=.033;}}
}
function frame(t){
 if(!last)last=t;if(playing)clock+=Math.min(.07,(t-last)/1000);last=t;
 while(playing&&clock>=1/60){
  clock-=1/60;
  step(s,Object.fromEntries(['left','right','jump','attack','use'].map(k=>[k,held[k]||pulse[k]])));
  for(const k in pulse)pulse[k]=false;
  for(const e of s.events){
   beep(e);
   if(!reduced&&['coin','switch','hurt','win'].includes(e))for(let i=0;i<7;i++)particles.push({x:s.p.x+14,y:s.p.y+15,vx:Math.cos(i*.9)*2,vy:Math.sin(i*.9)*3,life:1,color:e==='hurt'?'#f88ab0':'#fdea9a'});
   if(e==='save'){persist();shelf();}
  }
  if(s.status==='won'){mode='won';panel(s.level===7?'SEVEN GATES CLEARED':'GATE CLEARED',s.gate.name,s.level===7?'You carried the lantern beyond the last gate.': 'The lantern is brighter. '+(s.route?'You chose '+s.route+'.':''),s.level===7?'Replay final gate':'Next gate');shelf();}
  if(s.status==='lost'){mode='lost';panel('TRY AGAIN',s.gate.name,s.notice,'Retry gate');}
 }
 ui();world();requestAnimationFrame(frame);
}
persist();shelf();panel('GATE '+s.level,s.gate.name,s.gate.text,progress.completed>0?'Resume next unlocked gate':'Awaken');requestAnimationFrame(frame);
