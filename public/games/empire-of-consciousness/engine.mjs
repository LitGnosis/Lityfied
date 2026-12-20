export const N=7,START_CORE=58,ORDERS=4,ENDS=17;
export const RESOURCE=['Gold','Light','Wisdom','Energy','Ancient Artifacts'];
export const labels={gold:'Gold',light:'Light',wisdom:'Wisdom',energy:'Energy',artifacts:'Ancient Artifacts'};
export const buildings={
 hall:{name:'Hall of Sovereignty',abbr:'H',hp:START_CORE,text:'Your live core. Its loss ends the campaign.'},
 mine:{name:'Crystal Mines',abbr:'M',hp:20,cost:{gold:17,energy:2},yield:{gold:6,light:2},text:'Produces Gold and Light. Crystal seam placement adds two Gold per cycle.'},
 temple:{name:'Temple of Knowledge',abbr:'T',hp:18,cost:{gold:20,light:5},yield:{wisdom:4,light:1},text:'Unlocks defensive and combat research and produces Wisdom.'},
 observatory:{name:'Astral Observatory',abbr:'O',hp:17,cost:{gold:22,light:5,wisdom:3},yield:{energy:5,wisdom:1},text:'Generates Energy and unlocks Rift Mapping.'},
 barracks:{name:'Guardian Barracks',abbr:'B',hp:24,cost:{gold:18,light:5},text:'Trains Guardians, recruits heroes, and supports up to six units.'},
 tower:{name:'Lantern Towers',abbr:'L',hp:23,cost:{gold:16,light:7,energy:3},text:'Fires on one nearby enemy each cycle. In range, it favors enemies nearest the Hall.'},
 portal:{name:'Portal Gates',abbr:'P',hp:19,cost:{gold:24,light:8,wisdom:5,energy:5},yield:{energy:2},text:'Unlocks the final seal and boosts hero movement in allied territory.'}
};
export const heroes={
 guardian:{name:'Lantern Guardian',glyph:'G',hp:15,attack:4,steps:1,cost:{gold:12,light:4},text:'Steady defender. Guard order makes a counterattack during raids.'},
 cipher:{name:'Cipher-9',glyph:'C',hp:25,attack:8,steps:2,cost:{gold:24,light:8,wisdom:4},hero:true,text:'A hard-hitting routebreaker. One living hero can seal the Mirror Gate.'},
 vespera:{name:'Vespera',glyph:'V',hp:22,attack:7,steps:2,cost:{gold:19,light:11,wisdom:5},hero:true,text:'A fast scout. Explores ruins for one less Energy.'}
};
export const research={
 wards:{name:'Lantern Warding',cost:{wisdom:8,light:4},text:'Lantern Towers deal 6 instead of 4 damage, to distance 3 instead of 2.'},
 drills:{name:'Guardian Drills',cost:{wisdom:7,gold:11},text:'All allied units gain +2 damage on striking and guarding.'},
 mapping:{name:'Rift Mapping',cost:{wisdom:10,energy:5},text:'Ruins yield three extra Energy; required to seal the Mirror Gate.'}
};
const id=(x,y)=>y*N+x, at=(i)=>[i%N,Math.floor(i/N)];
export const HALL=id(3,3),GATE=id(6,3);
export const dist=(a,b)=>{const [x,y]=at(a),[u,v]=at(b);return Math.abs(x-u)+Math.abs(y-v);};
export function adjacent(i){
 const [x,y]=at(i),v=[];if(x>0)v.push(id(x-1,y));if(x<N-1)v.push(id(x+1,y));if(y>0)v.push(id(x,y-1));if(y<N-1)v.push(id(x,y+1));return v;
}
export const PLAN=[
 {turn:2,tile:id(3,0),name:'Ash Raider',hp:10,power:4},
 {turn:3,tile:id(0,3),name:'Veil Raider',hp:12,power:4},
 {turn:5,tile:id(3,6),name:'Shattered Vanguard',hp:16,power:5},
 {turn:6,tile:id(5,0),name:'Ash Raider',hp:11,power:4},
 {turn:8,tile:id(0,5),name:'Graven Breaker',hp:18,power:6},
 {turn:9,tile:id(6,5),name:'Mirror Venator',hp:15,power:5},
 {turn:11,tile:id(3,0),name:'Graven Breaker',hp:20,power:6},
 {turn:12,tile:id(0,3),name:'Mirror Venator',hp:18,power:5},
 {turn:14,tile:id(3,6),name:'Hollow Champion',hp:27,power:7},
 {turn:15,tile:id(5,0),name:'Graven Breaker',hp:22,power:6},
 {turn:17,tile:id(6,5),name:'Hollow Champion',hp:32,power:8}
];
const ruins=new Map([[id(1,3),'Echo Archive'],[id(5,1),'Fallen Observatory'],[id(1,5),'Candle Catacomb'],[id(5,4),'Astra Vault']]);
const quartz=new Set([id(2,3),id(3,1),id(4,4),id(0,4),id(4,0)]);
const rocks=new Set([id(0,1),id(2,0),id(4,6),id(5,5),id(0,6)]);
const valid=i=>Number.isInteger(i)&&i>=0&&i<N*N;
const say=(s,message)=>{s.log.unshift(message);s.log=s.log.slice(0,28);s.last=message;};
const camp=(s,key)=>Object.values(s.structures).some(b=>b.key===key&&!b.pending&&b.hp>0);
const military=(s,i)=>s.units.find(u=>u.tile===i&&u.hp>0);
const foe=(s,i)=>s.enemies.find(u=>u.tile===i&&u.hp>0);
const canPay=(s,c)=>Object.entries(c).every(([key,num])=>s.stock[key]>=num);
function pay(s,c){for(const [key,num] of Object.entries(c))s.stock[key]-=num;}
function gain(s,c){for(const [key,num] of Object.entries(c))s.stock[key]+=num;}
const spend=(s)=>{s.orders--;s.decisions++;};
const guardUnit=(tile)=>({id:1,key:'guardian',name:'Lantern Guardian',tile,hp:heroes.guardian.hp,max:heroes.guardian.hp,spent:false,guard:true});
export function start(){
 const tiles=Array.from({length:N*N},(_,i)=>({id:i,owned:dist(i,HALL)<=2,kind:i===GATE?'gate':ruins.has(i)?'ruin':quartz.has(i)?'crystal':rocks.has(i)?'rock':'plain',site:ruins.get(i)||'',looted:false}));
 const s={cycle:1,orders:ORDERS,finished:false,won:false,stock:{gold:110,light:40,wisdom:14,energy:16,artifacts:0},tiles,
  structures:{[HALL]:{key:'hall',hp:START_CORE,max:START_CORE,pending:false}},
  units:[guardUnit(id(3,2))],enemies:[{id:2,tile:GATE,name:'Mirror Gate Titan',hp:33,max:33,power:6,guard:true}],
  initiative:2,decisions:0,built:0,trained:0,scouted:0,strikes:0,defeated:0,tech:{},pendingResearch:[],queue:[],log:[],last:''};
 say(s,'Found your kingdom. A northern raid is due in cycle 2.');return s;
}
export function statusTile(s,i){
 if(!valid(i))return 'Unknown tile';const t=s.tiles[i],b=s.structures[i],m=military(s,i),e=foe(s,i);
 const [x,y]=at(i),parts=[String.fromCharCode(65+x)+(y+1),t.owned?'claimed':'uncharted'];
 if(t.kind==='rock')parts.push('impassable rock');
 if(t.kind==='crystal')parts.push('crystal seam');
 if(t.kind==='ruin')parts.push(t.site+(t.looted?' explored':' unexplored'));
 if(t.kind==='gate')parts.push('Mirror Gate');
 if(b)parts.push(buildings[b.key].name+' '+b.hp+' HP'+(b.pending?' constructing':''));
 if(m)parts.push(m.name+' '+m.hp+' HP');
 if(e)parts.push(e.name+' '+e.hp+' HP');
 return parts.join(' · ');
}
function reason(s,kind,i,key){
 if(s.finished)return 'The campaign has ended.';
 if(s.orders<1)return 'No orders left this cycle.';
 if(!valid(i))return 'Select a map square.';
 const t=s.tiles[i];
 if(kind==='build'){
  const spec=buildings[key];
  if(!spec||key==='hall')return 'Choose a building.';
  if(!t.owned)return 'Claim the territory with a unit first.';
  if(t.kind==='rock'||t.kind==='gate'||t.kind==='ruin'&&!t.looted)return 'This tile cannot hold a building yet.';
  if(s.structures[i]||foe(s,i))return 'This tile is occupied.';
  if(Object.values(s.structures).filter(b=>b.key===key).length>=(key==='tower'?4:key==='mine'?3:1))return 'Building limit reached.';
  if(key==='portal'&&!camp(s,'observatory'))return 'An Astral Observatory is required for Portal Gates.';
  if(!canPay(s,spec.cost))return 'Not enough resources.';
 }
 if(kind==='train'){
  if(!camp(s,'barracks'))return 'Build Guardian Barracks first.';
  if(!t.owned||t.kind==='rock'||t.kind==='gate'||foe(s,i)||military(s,i)||s.queue.some(q=>q.tile===i))return 'Select a clear allied tile for recruitment.';
  const u=heroes[key];if(!u)return 'Choose a unit.';
  if(s.units.length+s.queue.length>=6)return 'Army capacity reached.';
  if(u.hero&&s.units.some(v=>v.key===key)||u.hero&&s.queue.some(v=>v.key===key))return 'That hero is already on the map or recruited.';
  if(!canPay(s,u.cost))return 'Not enough resources.';
 }
 if(kind==='research'){
  if(!camp(s,'temple'))return 'Build a Temple of Knowledge first.';
  const v=research[key];if(!v)return 'Choose a study.';
  if(s.tech[key]||s.pendingResearch.includes(key))return 'Already researched or underway.';
  if(key==='mapping'&&!camp(s,'observatory'))return 'Rift Mapping needs the Astral Observatory.';
  if(!canPay(s,v.cost))return 'Not enough resources.';
 }
 if(kind==='explore'){
  if(t.kind!=='ruin'||t.looted)return 'Select an unexplored named ruin.';
  const u=military(s,i);
  if(!u||u.spent)return 'Move a fresh unit onto this ruin or wait until next cycle.';
  if(foe(s,i))return 'Defeat the enemy occupying the ruin.';
  if(s.stock.energy<(u.key==='vespera'?3:4))return 'Not enough Energy to enter.';
 }
 if(kind==='seal'){
  const u=s.units.find(v=>heroes[v.key].hero&&dist(v.tile,GATE)<=1&&!v.spent);
  if(!u)return 'A ready hero must stand next to the Mirror Gate.';
  if(s.enemies.some(v=>v.hp>0&&dist(v.tile,GATE)<=1))return 'Defeat the Titan and nearby enemies first.';
  if(!s.tech.mapping||!camp(s,'portal'))return 'Complete Rift Mapping and a Portal Gate first.';
  if(!canPay(s,{artifacts:2,energy:12,light:9}))return 'The seal needs 2 Artifacts, 12 Energy, and 9 Light.';
 }
 return '';
}
export const why=reason;
function finish(s,win,message){s.finished=true;s.won=win;s.orders=0;say(s,message);}
export function act(s,kind,i,key){
 if(reason(s,kind,i,key))return false;
 if(kind==='build'){
   const spec=buildings[key];pay(s,spec.cost);s.structures[i]={key,hp:spec.hp,max:spec.hp,pending:true};
   s.built++;say(s,spec.name+' founded. Completes next cycle.');
 }else if(kind==='train'){
   const spec=heroes[key];pay(s,spec.cost);s.queue.push({key,tile:i});s.trained++;say(s,spec.name+' ordered. Arrives next cycle.');
 }else if(kind==='research'){
   pay(s,research[key].cost);s.pendingResearch.push(key);say(s,research[key].name+' research queued.');
 }else if(kind==='explore'){
   const u=military(s,i);pay(s,{energy:u.key==='vespera'?3:4});
   s.tiles[i].looted=true;s.tiles[i].owned=true;u.spent=true;s.scouted++;
   gain(s,{gold:7,light:3,wisdom:4,energy:s.tech.mapping?5:2,artifacts:1});
   say(s,'Recovered an Ancient Artifact at '+s.tiles[i].site+'.');
 }else if(kind==='seal'){
   pay(s,{artifacts:2,energy:12,light:9});spend(s);
   finish(s,true,'Victory. The Mirror Gate is sealed and the Hall of Sovereignty stands.');return true;
 }else return false;
 spend(s);return true;
}
const rank=(u)=>heroes[u.key].attack;
function prune(s){s.units=s.units.filter(u=>u.hp>0);s.enemies=s.enemies.filter(e=>e.hp>0);}
function hitEnemy(s,e,amount){
 e.hp-=amount;
 if(e.hp<=0){
  s.defeated++;gain(s,e.guard?{gold:12,light:7,energy:7}:{gold:3});
  say(s,e.name+' defeated.');
 }
}
function walkable(s,i){return s.tiles[i].kind!=='rock'&&!foe(s,i)&&!military(s,i);}
function route(from,goal,pass){
 const open=[{tile:from,history:[]}],seen=new Set([from]);
 while(open.length){
  const node=open.shift();if(goal(node.tile))return node.history;
  for(const tile of adjacent(node.tile)){if(seen.has(tile)||!pass(tile))continue;seen.add(tile);open.push({tile,history:[...node.history,tile]});}
 }
 return null;
}
export function moveCheck(s,uid,i){
 if(s.finished||s.orders<1||!valid(i))return 'An available order and a map square are needed.';
 const u=s.units.find(q=>q.id===uid);if(!u||u.spent)return 'This unit already acted or is unavailable.';
 const e=foe(s,i);
 if(e)return dist(u.tile,i)===1?'':'Select an adjacent enemy to strike.';
 if(u.tile===i)return 'Select another tile or issue Guard.';
 const bonus=heroes[u.key].hero&&camp(s,'portal')&&s.tiles[i].owned?1:0;
 const path=route(u.tile,p=>p===i,j=>walkable(s,j));
 return !path||path.length>heroes[u.key].steps+bonus?'Destination out of range or blocked.':'';
}
export function move(s,uid,i){
 if(moveCheck(s,uid,i))return false;
 const u=s.units.find(q=>q.id===uid),e=foe(s,i);u.spent=true;u.guard=false;spend(s);
 if(e){
  s.strikes++;hitEnemy(s,e,rank(u)+(s.tech.drills?2:0));
  if(e.hp>0)u.hp-=Math.max(2,e.power-1);
  if(e.hp>0)say(s,u.name+' struck '+e.name+' and took return damage.');
  prune(s);
 }else{
  const fresh=!s.tiles[i].owned;u.tile=i;s.tiles[i].owned=true;
  say(s,u.name+(fresh?' claimed new territory.':' repositioned.'));
 }
 return true;
}
export function holdCheck(s,uid){const u=s.units.find(q=>q.id===uid);return s.finished||s.orders<1||!u||u.spent?'Select a ready unit and keep an order available.':'';}
export function hold(s,uid){
 const u=s.units.find(q=>q.id===uid);if(s.finished||s.orders<1||!u||u.spent)return false;
 u.spent=true;u.guard=true;u.hp=Math.min(u.max,u.hp+2);spend(s);
 say(s,u.name+' braces and recovers up to 2 HP.');return true;
}
export function repairCheck(s,i){const b=s.structures[i];return !b||s.finished||s.orders<1||b.hp>=b.max||!canPay(s,{gold:8,light:3})?'Select a damaged building; requires one order, 8 Gold and 3 Light.':'';}
export function repair(s,i){
 const b=s.structures[i],fee={gold:8,light:3};
 if(!b||s.finished||s.orders<1||b.hp>=b.max||!canPay(s,fee))return false;
 b.hp=Math.min(b.max,b.hp+10);pay(s,fee);spend(s);say(s,buildings[b.key].name+' repaired.');return true;
}
function spawn(s){
 for(const h of PLAN.filter(e=>e.turn===s.cycle)){
  const options=[h.tile,...adjacent(h.tile)].filter(i=>s.tiles[i].kind!=='rock'&&!foe(s,i)&&!military(s,i)&&!s.structures[i]);
  if(!options.length){say(s,'Bastions blocked an enemy entry from the frontier.');continue;}
  const tile=options[0];s.enemies.push({...h,tile,id:++s.initiative,max:h.hp,guard:false});
  say(s,h.name+' entered at '+statusTile(s,tile).split(' · ')[0]+'.');
 }
}
function towers(s){
 const distance=s.tech.wards?3:2,damage=s.tech.wards?6:4;
 for(const [str,b] of Object.entries(s.structures)){
  if(b.key!=='tower'||b.pending||b.hp<=0)continue;
  const i=Number(str),target=s.enemies.filter(e=>e.hp>0&&dist(e.tile,i)<=distance).sort((a,b)=>dist(a.tile,HALL)-dist(b.tile,HALL)||a.hp-b.hp)[0];
  if(target){hitEnemy(s,target,damage);if(target.hp>0)say(s,'A Lantern Tower hit '+target.name+'.');}
 }
}
function raid(s){
 for(const e of s.enemies){
  if(e.hp<=0)continue;
  const next=adjacent(e.tile);
  const men=s.units.filter(u=>u.hp>0&&next.includes(u.tile)).sort((a,b)=>Number(!heroes[b.key].hero)-Number(!heroes[a.key].hero)||a.hp-b.hp);
  if(men.length){
   const u=men[0],damage=u.guard?Math.max(1,e.power-2):e.power;
   u.hp-=damage;
   if(u.guard){hitEnemy(s,e,Math.max(2,rank(u)-1+(s.tech.drills?2:0)));u.guard=false;}
   if(u.hp<=0)say(s,u.name+' fell to '+e.name+'.');
   continue;
  }
  const building=next.filter(i=>s.structures[i]).sort((a,b)=>Number(b===HALL)-Number(a===HALL)||dist(a,HALL)-dist(b,HALL))[0];
  if(building!==undefined&&!e.guard){
   const b=s.structures[building];b.hp-=e.power;
   if(b.hp<=0){if(building===HALL){finish(s,false,'Defeat. The raiders destroyed the Hall of Sovereignty.');return;}
      delete s.structures[building];s.tiles[building].owned=false;say(s,buildings[b.key].name+' fell during a raid.');}
   else say(s,e.name+' damaged '+buildings[b.key].name+'.');
   continue;
  }
  if(!e.guard){
   const path=route(e.tile,p=>dist(p,HALL)===1,p=>s.tiles[p].kind!=='rock'&&!military(s,p)&&!foe(s,p)&&!s.structures[p]);
   if(path?.length)e.tile=path[0];
  }
 }
 prune(s);
}
export function next(s){
 if(s.finished)return false;
 s.cycle++;
 if(s.cycle>ENDS){finish(s,false,'Defeat. The unsealed Mirror Gate overtook the kingdom.');return true;}
 s.orders=ORDERS;
 for(const b of Object.values(s.structures)){if(b.pending)b.pending=false;}
 for(const key of s.pendingResearch){s.tech[key]=true;say(s,research[key].name+' complete.');}
 s.pendingResearch=[];
 for(const {key,tile} of s.queue){
  const spec=heroes[key],pos=[tile,...adjacent(tile)].find(i=>s.tiles[i].owned&&walkable(s,i));
  if(pos!==undefined){s.units.push({id:++s.initiative,key,name:spec.name,tile:pos,hp:spec.hp,max:spec.hp,spent:false,guard:false});say(s,spec.name+' arrived.');}
  else say(s,'Recruitment failed because nearby tiles were blocked.');
 }
 s.queue=[];
 gain(s,{gold:5,light:2,wisdom:1,energy:3});
 for(const [tile,b] of Object.entries(s.structures)){
   if(buildings[b.key].yield)gain(s,buildings[b.key].yield);
   if(b.key==='mine'&&s.tiles[tile].kind==='crystal')s.stock.gold+=2;
 }
 s.units.forEach(u=>u.spent=false);
 spawn(s);towers(s);raid(s);
 if(!s.finished)say(s,'Cycle '+s.cycle+' · '+s.orders+' orders ready.');
 return true;
}
export function objective(s){
 if(s.finished)return s.last;
 if(!camp(s,'barracks')||!camp(s,'temple'))return 'Found your kingdom: complete Guardian Barracks and the Temple of Knowledge.';
 if(!s.units.some(u=>heroes[u.key].hero)||s.scouted<2)return 'Relic road: recruit a hero and explore at least two named ruins.';
 if(!s.tech.mapping||!camp(s,'portal'))return 'Open the route: complete Rift Mapping and build Portal Gates.';
 if(s.enemies.some(e=>e.guard))return 'Break the gate guard: defeat the Mirror Gate Titan at G4.';
 return 'Seal the Mirror Gate: a ready nearby hero, 2 Artifacts, 12 Energy and 9 Light.';
}
