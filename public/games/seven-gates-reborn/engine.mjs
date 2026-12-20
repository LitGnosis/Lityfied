export const W=960,H=500, PW=28, PH=42, MAX=7;
const P=(x,y,w,h=16)=>({x,y,w,h});
const BASE=P(0,420,960,80);
const FLOOR=()=>({...BASE});
const C=(x,y,id)=>({x,y,id});
export const STAGES=[
{name:'The Broken Threshold',mechanic:'Platforming',text:'Leap the three breaks. Find the Dawn sigil near the far ledge.',platforms:[P(0,420,162,80),P(207,392,130),P(391,358,133),P(576,392,114),P(742,420,218,80)],sigils:[C(815,389,'dawn')],coins:[C(270,361,'1a'),C(458,326,'1b')]},
{name:'Hall of Echoes',mechanic:'Clue and relay sequence',text:'Wake the lantern in the order etched into the wall: Sun, Mirror, Lantern. Press Use at each relay.',platforms:[FLOOR(),P(255,325,125),P(543,348,139)],relays:[{x:168,label:'Mirror'},{x:460,label:'Sun'},{x:753,label:'Lantern'}],order:['Sun','Mirror','Lantern'],coins:[C(280,291,'2a'),C(681,318,'2b')]},
{name:'The Wardens’ Trial',mechanic:'Combat arena',text:'Defeat all three hollow wardens. Strike nearby or spring onto their crowns.',platforms:[FLOOR(),P(260,322,133),P(520,296,130),P(735,337,135)],enemies:[{x:299,hp:1,min:211,max:399},{x:515,hp:2,min:440,max:609},{x:750,hp:1,min:676,max:819}],coins:[C(307,284,'3a'),C(572,259,'3b')]},
{name:'Cistern of Still Water',mechanic:'Environmental valves',text:'Open both valves to raise the sunken bridge. The first valve is on the entrance bank; the second is on the island.',platforms:[P(0,420,192,80),P(425,420,118,80),P(795,420,165,80)],valves:[{x:122,segments:[P(189,400,95),P(319,394,106)]},{x:487,segments:[P(543,395,93),P(667,400,98)]}],water:true,coins:[C(352,362,'4a'),C(723,368,'4b')]},
{name:'The Watchlight',mechanic:'Timing and sigils',text:'Two sigils unlock the far gate. Jump the sweeping ground light or let its dark phase pass.',platforms:[FLOOR(),P(190,328,110),P(414,310,112),P(640,319,130)],watch:true,sigils:[C(255,294,'watch-west'),C(704,285,'watch-east')],coins:[C(450,275,'5a'),C(850,387,'5b')]},
{name:'Crossroads of Choice',mechanic:'Alternate routes',text:'Take the lift beside the first marker or walk the lower passage past the guard. Either route reaches the exit.',platforms:[FLOOR(),P(208,256,482),P(742,318,108)],lift:{x:168},enemies:[{x:601,hp:3,min:415,max:723}],upper:true,coins:[C(474,223,'6a'),C(496,390,'6b')]},
{name:'The Hollow Architect',mechanic:'Multi-phase boss',text:'The Architect shields itself between openings. Dodge its glow and strike when the seal turns gold.',platforms:[FLOOR(),P(223,322,128),P(616,326,124)],boss:true,coins:[C(239,285,'7a'),C(697,289,'7b')]}
];
const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
const near=(p,x,n=46)=>Math.abs(p.x+PW/2-x)<n;
export const EMPTY=Object.freeze({completed:0,collected:[],upgrades:{ward:0,stride:0,flame:0}});
export const SHOP={ward:{label:'Protect: Ward',cost:3,detail:'+1 maximum heart'},stride:{label:'Evolve: Stride',cost:3,detail:'A little more run speed'},flame:{label:'Awaken: Flame',cost:4,detail:'Longer strike reach'}};
export function wallet(progress){return progress.collected.length-Object.entries(SHOP).reduce((n,[k,v])=>n+(progress.upgrades[k]||0)*v.cost,0);}
export function upgrade(progress,key){if(!SHOP[key]||progress.upgrades[key]||wallet(progress)<SHOP[key].cost)return false;progress.upgrades[key]=1;return true;}
export function start(level,progress=structuredClone(EMPTY)){
 const g=STAGES[level-1];if(!g)throw RangeError('Unknown gate');
 return {level,gate:g,progress,p:{x:43,y:370,w:PW,h:PH,vx:0,vy:0,d:1,ground:false,inv:0,hp:4+(progress.upgrades.ward||0)},tick:0,elapsed:0,flags:[],relay:0,shadows:[],status:'playing',notice:g.text,attack:0,charge:0,
 enemies:(g.enemies||[]).map(o=>({...o,y:383,dir:1,w:30,h:37,stun:0})),boss:g.boss?{x:524,y:340,w:59,h:80,hp:9,hit:0,phase:1,t:0,dir:1}:null,events:[],pressed:{},route:'',coins:0};
}
export function platforms(s){return [...s.gate.platforms,...(s.gate.valves||[]).flatMap((v,i)=>s.flags.includes('v'+i)?v.segments:[])];}
export function open(s){
 if(s.gate.sigils&&s.gate.sigils.some(c=>!s.flags.includes(c.id)))return false;
 if(s.gate.relays&&s.relay!==s.gate.order.length)return false;
 if(s.gate.enemies&&s.level===3&&s.enemies.some(e=>e.hp>0))return false;
 if(s.gate.valves&&s.gate.valves.some((v,i)=>!s.flags.includes('v'+i)))return false;
 if(s.boss?.hp>0)return false;
 return true;
}
function hurt(s,amount=1){const p=s.p;if(p.inv>0)return; p.hp-=amount;p.inv=.92;p.vx=-p.d*5;p.vy=-6;s.events.push('hurt');if(p.hp<=0){s.status='lost';s.notice='The gate pushed back. Retry from this gate.'}}
function move(s,l,r,jump){
 const p=s.p,old=p.y; const speed=4.8+(s.progress.upgrades.stride||0)*.65;
 p.vx=(Number(Boolean(r))-Number(Boolean(l)))*speed;
 if(p.vx)p.d=Math.sign(p.vx);
 if(jump&&p.ground){p.vy=-12.7;p.ground=false;s.events.push('jump');}
 p.vy=Math.min(15,p.vy+.55);p.x=Math.max(4,Math.min(W-PW-4,p.x+p.vx));p.y+=p.vy;p.ground=false;
 if(p.vy>=0)for(const b of platforms(s).sort((a,b)=>a.y-b.y)){
  if(p.x+PW>b.x+1&&p.x<b.x+b.w-1&&old+PH<=b.y+1&&p.y+PH>=b.y){p.y=b.y-PH;p.vy=0;p.ground=true;break;}
 }
 if(p.y>H+46){s.status='lost';s.notice='You fell beyond the lantern line. Retry from this gate.';s.events.push('hurt');}
}
function collectibles(s){
 for(const o of [...s.gate.coins,...(s.gate.sigils||[])]){
  if(s.flags.includes(o.id)||Math.abs(s.p.x+PW/2-o.x)>25||Math.abs(s.p.y+PH/2-o.y)>25)continue;
  s.flags.push(o.id);s.events.push('coin');
  if(s.gate.coins.includes(o)&&!s.progress.collected.includes(o.id)){s.progress.collected.push(o.id);s.coins++;s.events.push('save');}
 }
}
function use(s){
 const p=s.p,g=s.gate;
 if(near(p,902,48)&&p.y>325){
  if(open(s)){s.status='won';s.progress.completed=Math.max(s.progress.completed,s.level);s.events.push('win','save');return;}
  s.notice='The gate is sealed. Finish this room’s objective first.';return;
 }
 if(g.relays&&p.y>325)for(const a of g.relays)if(near(p,a.x)){
  if(a.label===g.order[s.relay]){s.relay++;s.events.push('switch');s.notice=s.relay===g.order.length?'The echoes agree. The far gate is open.':'Relay lit: '+a.label+'.';}
  else if(s.relay<g.order.length){s.relay=a.label===g.order[0]?1:0;s.notice='The echoes reset. Read the order on the wall.';}
  return;
 }
 if(g.valves&&p.y>322)for(let i=0;i<g.valves.length;i++)if(near(p,g.valves[i].x)){
  if(!s.flags.includes('v'+i)){s.flags.push('v'+i);s.events.push('switch');s.notice='The valve raised a bridge segment.';}return;
 }
 if(g.lift&&near(p,g.lift.x,55)&&p.y>305){p.x=226;p.y=208;p.vy=0;s.route='Upper Walk';s.notice='Upper Walk unlocked. Drop from the far ledge to the exit.';s.events.push('switch');}
}
export function watchLight(s){
 const phase=s.elapsed%4.4;return {active:phase>1.25,x:210+Math.sin(s.elapsed*1.38)*315+315};
}
function combat(s,attack){
 const p=s.p;
 if(attack&&s.charge<=0){s.attack=.15;s.charge=.31;s.events.push('strike');}
 const reach=64+(s.progress.upgrades.flame||0)*31;
 if(s.charge>0)s.charge-=1/60;
 if(s.attack>0)s.attack-=1/60;
 for(const e of s.enemies)if(e.hp>0){
  if(e.stun<=0)e.x+=e.dir*(s.level===6?1.8:1.12);
  if(e.x<e.min||e.x>e.max)e.dir*=-1;
  if(e.stun>0)e.stun-=1/60;
  const hx=(e.x+15)-(p.x+PW/2),close=Math.abs(hx)<reach&&Math.abs(e.y-p.y)<46;
  if(e.stun<=0&&s.attack>0&&close&&(Math.sign(hx)===p.d||Math.abs(hx)<22)){
   e.hp--;e.stun=.52;e.x+=p.d*15;s.events.push('switch');continue;
  }
  if(overlap(p,e)){
   if(p.vy>1&&p.y+PH-e.y<22&&e.stun<=0){e.hp--;e.stun=.49;p.vy=-8.2;s.events.push('switch');continue;}
   if(e.stun<=0)hurt(s);
  }
 }
 const b=s.boss;
 if(!b||b.hp<=0)return;
 b.phase=b.hp>6?1:b.hp>3?2:3;
 b.t+=1/60;b.x+=b.dir*[0,1.02,1.55,2.06][b.phase];
 if(b.x<370||b.x>735)b.dir*=-1;
 if(b.hit>0)b.hit-=1/60;
 const vulnerable=bossOpen(b),hx=b.x+b.w/2-(p.x+PW/2);
 if(vulnerable&&b.hit<=0&&s.attack>0&&Math.abs(hx)<reach+15&&Math.abs(p.y-b.y)<53&&(Math.sign(hx)===p.d||Math.abs(hx)<30)){
  b.hp--;b.hit=.43;b.x+=p.d*10;s.events.push('switch');
  if(b.hp===0){s.notice='The last seal is broken. Use the final gate.';s.events.push('win');}
 }else if(overlap(p,b)&&b.hit<=0)hurt(s);
 const pulse=(!vulnerable&&b.t%2.6<.18);
 if(pulse&&b.phase>1&&p.y+PH>393&&Math.abs(hx)<(b.phase===3?183:103))hurt(s);
}
export function bossOpen(b){const cycles=[0,2.8,2.5,2.3], gaps=[0,1.1,1.3,1.35];return b.t%cycles[b.phase]>gaps[b.phase];}
export function step(s,input={}){
 if(s.status!=='playing')return s;
 s.events=[];s.tick++;s.elapsed=s.tick/60;
 if(s.p.inv>0)s.p.inv-=1/60;
 const jump=!!input.jump&&!s.pressed.jump,useDown=!!input.use&&!s.pressed.use,attack=!!input.attack&&!s.pressed.attack;
 s.pressed={jump:!!input.jump,use:!!input.use,attack:!!input.attack};
 move(s,input.left,input.right,jump);
 if(s.status!=='playing')return s;
 collectibles(s);combat(s,attack);
 if(s.gate.watch){const w=watchLight(s);if(w.active&&s.p.y+PH>389&&near(s.p,w.x,24))hurt(s);}
 if(s.gate.upper&&!s.route&&s.p.x>540&&s.p.y>345){s.route='Lower Walk';s.notice='Lower Walk route taken. Reach the exit ahead.';}
 if(useDown&&s.status==='playing')use(s);
 return s;
}