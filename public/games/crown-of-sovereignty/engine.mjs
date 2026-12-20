export const RULES=Object.freeze({seconds:222,tick:.1,core:620,energy:10,units:12,laneUnits:5});
export const GATES=Object.freeze([
 {id:'lantern',name:'Lantern Gate',effect:'Generates 0.31 extra energy per second while held.',color:'#f9c76d'},
 {id:'mirror',name:'Mirror Gate',effect:'Reduces damage to your units in this lane and discounts your first tactic every 8 seconds.',color:'#96f2e8'},
 {id:'storm',name:'Storm Gate',effect:'Moves your units 24% faster and gives attacks in this lane +1 damage.',color:'#d4a5fb'}
]);
const u=(id,name,cost,hp,hit,range,speed,gap,trait)=>({id,name,cost,hp,hit,range,speed,gap,trait,kind:'unit'});
const t=(id,name,cost,wait,trait)=>({id,name,cost,wait,trait,kind:'tactic'});
export const cards=Object.freeze([
 u('warden','Pulse Warden',3,24,3,3,4.5,1.5,'guard'),
 u('lantern','Lantern Guard',2,11,3,3,6.0,1.2,'line'),
 u('strider','Veil Strider',3,12,4,3,8.2,1.25,'rush'),
 u('seer','Aster Seer',3,9,3,14,4.9,1.55,'range'),
 u('smith','Ember Smith',4,19,5,5,4.3,1.65,'siege'),
 u('tender','Bloom Tender',3,12,2,9,5.5,1.7,'heal'),
 u('sentinel','Crown Sentinel',5,33,5,3,3.85,1.75,'guard'),
 t('pulse','Mirror Pulse',3,10,'pulse'),
 t('veil','Sovereign Veil',2,12,'veil'),
 t('roots','Signal Bind',2,10,'roots')
]);
export const pool=Object.freeze(Object.fromEntries(cards.map(x=>[x.id,x])));
export const starter=Object.freeze({
 'Lantern Vanguard':['warden','lantern','seer','smith','pulse','veil'],
 'Veil Saboteurs':['strider','seer','tender','lantern','roots','pulse'],
 'Crown Bastion':['sentinel','warden','tender','smith','veil','roots']
});
export const lanes=['West','Center','East'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const enemy=side=>1-side,dir=side=>side===0?1:-1,home=side=>side===0?5:95;
const actor=side=>side===0?'You':'CPU';
const event=(s,text)=>{s.log.unshift(text);s.log=s.log.slice(0,15);s.last=text;};
const prng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
export function legalDeck(list){
 return Array.isArray(list)&&list.length===6&&new Set(list).size===6&&list.every(id=>pool[id])&&list.filter(id=>pool[id].kind==='unit').length>=4;
}
function player(deck){return {deck:deck.slice(),hp:RULES.core,energy:4,veil:0,cool:{},stance:['advance','advance','advance'],recharge:0,captures:0,deployed:0,casts:0,hits:0,damage:0,turretAt:0};}
export function create(a,b,seed=4011){
 if(!legalDeck(a)||!legalDeck(b))throw new Error('Choose six different cards, at least four units.');
 const s={time:0,winner:null,finished:false,units:[],players:[player(a),player(b)],random:prng(seed),nextId:0,aiAt:1.7,nextShift:24,shifts:0,
  gate:{lane:1,type:0,owner:null,claim:null,progress:0},log:[],last:'',fx:[],effectId:0};
 event(s,'Protect your core. Capture or deny the shifting gateway.');return s;
}
const sec=x=>Math.round(x*10)/10;
const units=(s,side,lane)=>s.units.filter(u=>u.side===side&&(lane===undefined||u.lane===lane)&&u.hp>0);
const gateOwn=(s,side,type,lane)=>s.gate.owner===side&&s.gate.type===type&&(lane===undefined||s.gate.lane===lane);
function price(s,side,c,lane){
 return c.cost-Number(c.kind==='tactic'&&s.players[side].recharge<=s.time&&gateOwn(s,side,1,lane));
}
export function availability(s,side,id,lane){
 if(s.finished||!Number.isInteger(side)||![0,1].includes(side)||!Number.isInteger(lane)||lane<0||lane>2)return 'Unavailable';
 const c=pool[id],p=s.players[side];
 if(!c||!p.deck.includes(id))return 'Not in this battle deck';
 if(p.cool[id]>s.time)return 'Cooldown '+Math.ceil(p.cool[id]-s.time)+'s';
 const cost=price(s,side,c,lane);
 if(p.energy+1e-6<cost)return 'Need '+cost+' energy';
 if(c.kind==='unit'&&(units(s,side).length>=RULES.units||units(s,side,lane).length>=RULES.laneUnits))return 'Formation at capacity';
 const own=units(s,side,lane),foes=units(s,enemy(side),lane);
 if(c.trait==='pulse'&&!foes.length)return 'No opponent in this lane';
 if(c.trait==='roots'&&!foes.length)return 'No opponent to bind';
 if(c.trait==='veil'&&!own.length&&!foes.some(u=>Math.abs(u.pos-home(side))<24))return 'Deploy a unit or target a threatened lane';
 return '';
}
export function setStance(s,side,lane,hold){
 if(s.finished||![0,1].includes(side)||![0,1,2].includes(lane))return false;
 const newStance=hold?'hold':'advance';if(newStance===s.players[side].stance[lane])return false;
 s.players[side].stance[lane]=newStance;
 if(side===0)event(s,lanes[lane]+': '+(hold?'hold at your forward rampart.':'advance and contest the gate.'));
 return true;
}
const flash=(s,lane,pos,kind,side)=>{s.fx.push({id:++s.effectId,lane,pos,kind,side,end:s.time+.45});};
export function deploy(s,side,id,lane){
 if(availability(s,side,id,lane))return false;
 const c=pool[id],p=s.players[side],cost=price(s,side,c,lane);
 p.energy=Math.max(0,p.energy-cost);p.cool[id]=s.time+(c.kind==='tactic'?c.wait:3.9);
 if(cost<c.cost)p.recharge=s.time+8;
 if(c.kind==='unit'){
  p.deployed++;
  s.units.push({side,lane,card:id,id:++s.nextId,pos:home(side)+dir(side)*3,hp:c.hp,max:c.hp,attackAt:s.time,
    shield:0,root:0,age:0,capture:0});
  flash(s,lane,home(side)+dir(side)*3,'deploy',side);
  event(s,actor(side)+' deployed '+c.name+' in '+lanes[lane]+'.');
 }else{
  p.casts++;
  const own=units(s,side,lane),foes=units(s,enemy(side),lane);
  if(c.trait==='pulse'){
   const target=foes.slice().sort((a,b)=>Math.abs(a.pos-50)-Math.abs(b.pos-50))[0];
   for(const u of foes)if(Math.abs(u.pos-target.pos)<=10)wound(s,u,8);
   flash(s,lane,target.pos,'pulse',side);
  }else if(c.trait==='roots'){
   foes.forEach(u=>{u.root=Math.max(u.root,s.time+4.5);});
   flash(s,lane,foes[0].pos,'root',side);
  }else{
   own.forEach(u=>{u.shield=Math.max(u.shield,6);});
   p.veil=Math.min(13,p.veil+7);
   flash(s,lane,home(side),'ward',side);
  }
  event(s,actor(side)+' cast '+c.name+' in '+lanes[lane]+'.');
 }
 return true;
}
function wound(s,u,amount){
 if(gateOwn(s,u.side,1,u.lane))amount=Math.max(1,amount*.73);
 const absorbed=Math.min(u.shield,amount);u.shield-=absorbed;u.hp-=amount-absorbed;
}
function hurtCore(s,side,damage){
 const p=s.players[side],foe=s.players[enemy(side)];
 const shield=Math.min(p.veil,damage);p.veil-=shield;const hit=damage-shield;p.hp=Math.max(0,p.hp-hit);foe.damage+=hit;
}
function selectTarget(u,foes,range){
 const chosen=foes.filter(v=>v.hp>0&&Math.abs(v.pos-u.pos)<=Math.max(range,3.37));
 if(!chosen.length)return null;
 chosen.sort((a,b)=>Number(pool[b.card].trait==='guard')-Number(pool[a.card].trait==='guard')||Math.abs(a.pos-u.pos)-Math.abs(b.pos-u.pos)||a.id-b.id);
 return chosen[0];
}
function battle(s,delta){
 const group=Array.from({length:6},()=>[]), strikes=[];
 for(const u of s.units)group[u.side*3+u.lane].push(u);
 for(const u of s.units){
  if(u.hp<=0)continue;
  const c=pool[u.card],allies=group[u.side*3+u.lane],foes=group[enemy(u.side)*3+u.lane],own=s.players[u.side];
  const rooted=u.root>s.time,storm=gateOwn(s,u.side,2,u.lane),hit=c.hit+(storm?1:0),distance=Math.abs(u.pos-home(enemy(u.side)));
  const eligible=selectTarget(u,foes,c.range);
  u.age+=delta;
  if(c.trait==='heal'&&u.attackAt<=s.time){
   const need=allies.filter(v=>v!==u&&v.hp>0&&v.hp<v.max-.1&&Math.abs(v.pos-u.pos)<11).sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];
   if(need){need.hp=Math.min(need.max,need.hp+4);u.attackAt=s.time+c.gap;flash(s,u.lane,need.pos,'heal',u.side);continue;}
  }
  if(eligible || distance<=c.range+(c.trait==='siege'?4:0)){
   if(u.attackAt<=s.time){
    if(eligible){strikes.push({unit:eligible,hit});flash(s,u.lane,eligible.pos,'hit',u.side);}
    else {strikes.push({side:enemy(u.side),hit:hit+(c.trait==='siege'?2:0)});flash(s,u.lane,home(enemy(u.side)),'hit',u.side);}
    own.hits++;u.attackAt=s.time+c.gap;
   }
   continue;
  }
  const holding=own.stance[u.lane]==='hold',post=u.side===0?22:78;
  let direction=dir(u.side);
  if(holding){
    if(Math.abs(u.pos-post)<.75)continue;
    direction=Math.sign(post-u.pos);
  }
  const nearGate=s.gate.lane===u.lane&&s.gate.owner!==u.side&&Math.abs(u.pos-50)<5.8;
  if(!holding&&nearGate&&!foes.some(x=>x.hp>0&&Math.abs(x.pos-50)<8)){u.capture+=delta;continue;}
  if(rooted)continue;
  const leader=allies.find(v=>v!==u&&v.hp>0&&direction*(v.pos-u.pos)>.03&&Math.abs(v.pos-u.pos)<2.35);
  if(leader)continue;
  const nearEnemy=foes.some(v=>v.hp>0&&Math.abs(v.pos-u.pos)<3.35);if(nearEnemy)continue;
  const step=delta*c.speed*(storm?1.24:1)*direction;u.pos=clamp(u.pos+step,6.5,93.5);
 }
 for(const side of [0,1]){
   const core=s.players[side];
   if(core.turretAt>s.time)continue;
   const target=s.units.filter(u=>u.side!==side&&u.hp>0&&Math.abs(home(side)-u.pos)<15)
      .sort((a,b)=>Math.abs(a.pos-home(side))-Math.abs(b.pos-home(side)))[0];
   if(target){core.turretAt=s.time+2.35;strikes.push({unit:target,hit:4});flash(s,target.lane,target.pos,'turret',side);}
 }
 for(const strike of strikes){if(strike.unit)wound(s,strike.unit,strike.hit);else hurtCore(s,strike.side,strike.hit);}
 s.units=s.units.filter(u=>u.hp>0);s.fx=s.fx.filter(f=>f.end>s.time).slice(-60);
}
function resolveGate(s,dt){
 const g=s.gate;
 const [a,b]=[0,1].map(side=>units(s,side,g.lane).filter(u=>Math.abs(u.pos-50)<6.8).length);
 if(a&&b||(!a&&!b)){g.progress=Math.max(0,g.progress-dt*.6);if(!g.progress)g.claim=null;return;}
 const candidate=a?0:1;
 if(candidate===g.owner){g.claim=null;g.progress=0;return;}
 if(g.claim!==candidate){g.claim=candidate;g.progress=0;}
 g.progress+=dt*(a+b>1?1.27:1);
 if(g.progress>=3){g.owner=candidate;g.progress=0;g.claim=null;s.players[candidate].captures++;flash(s,g.lane,50,'capture',candidate);
   event(s,actor(candidate)+' captured '+GATES[g.type].name+' in '+lanes[g.lane]+'.');}
}
function shift(s){
 const old=s.gate,lane=(old.lane+1+Math.floor(s.random()*2))%3,type=(old.type+1)%3;
 s.gate={lane,type,owner:null,claim:null,progress:0};s.shifts++;s.nextShift+=24;
 event(s,GATES[type].name+' shifted to '+lanes[lane]+'.');
}
export function cpuAction(s){
 if(s.finished)return null;
 const side=1,p=s.players[side];
 const options=[];
 for(let lane=0;lane<3;lane++){
  const foes=units(s,0,lane),own=units(s,1,lane),danger=foes.filter(u=>u.pos>66).reduce((n,u)=>n+pool[u.card].hit,0);
  const justGate=s.gate.lane===lane&&s.gate.owner!==side, oppClose=foes.filter(u=>u.pos>80).length;
  for(const id of p.deck){
   if(availability(s,side,id,lane))continue;
   const card=pool[id];let score=0;
   if(card.kind==='unit'){
    score=1.5+Math.min(4,danger*.34)+Number(justGate)*1.9-own.length*.92+s.random()*.28;
    if(card.trait==='guard'&&danger>=4)score+=1.7;
    if(card.trait==='range'&&own.length&&pool[own[0].card].trait==='guard')score+=1.25;
    if(card.trait==='siege'&&foes.length===0)score+=.75;
    if(card.trait==='heal'&&own.some(u=>u.hp<=u.max-4))score+=1.45;
    if(card.trait==='rush'&&justGate&&!own.length)score+=1.2;
    if(card.cost>=4&&p.energy<5.2&&danger<6)score-=.65;
   }else if(card.trait==='pulse')score=foes.length>=2?5.8+oppClose*.8:foes[0]?.hp<=8?4.55+oppClose:1.3+oppClose;
   else if(card.trait==='roots')score=danger>=7||justGate&&foes.length>=2?5.4:1;
   else if(card.trait==='veil')score=own.length>=2&&foes.length?4.8+oppClose*.45:p.hp<38&&oppClose?5.4:1;
   options.push({id,lane,score});
  }
 }
 const best=options.sort((a,b)=>b.score-a.score)[0];
 if(!best||best.score<2.0&&p.energy<7.2)return null;
 return best;
}
export function step(s,delta,{cpu=true}={}){
 if(s.finished||!Number.isFinite(delta)||delta<=0)return;
 const dt=Math.min(RULES.tick,delta);s.time=sec(s.time+dt);
 if(s.time>=s.nextShift)shift(s);
 for(let side=0;side<2;side++){
  const p=s.players[side];
  p.energy=Math.min(RULES.energy,p.energy+dt*(.61+(gateOwn(s,side,0)?.31:0)));
 }
 if(cpu&&s.time>=s.aiAt){
  const a=cpuAction(s);if(a)deploy(s,1,a.id,a.lane);
  s.aiAt=s.time+(a?2.1+s.random()*1.35:1.25);
 }
 battle(s,dt);resolveGate(s,dt);
 const [a,b]=s.players;
 if(a.hp<=0||b.hp<=0||s.time>=RULES.seconds){
  s.finished=true;s.winner=Math.abs(a.hp-b.hp)>.01?(a.hp>b.hp?0:1):a.captures===b.captures?null:a.captures>b.captures?0:1;
  event(s,s.winner===0?'Victory. Your Sovereign Core held.':s.winner===1?'Defeat. The CPU prevailed.':'Draw. Both Sovereign Cores held equally.');
 }
}
