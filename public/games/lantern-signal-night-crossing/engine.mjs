export const W=17,H=13;
const Pos=(x,y)=>({x,y}),near=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y), same=(a,b)=>near(a,b)===0;
function layout(set){const m=Array.from({length:H},(_,y)=>Array.from({length:W},(_,x)=>x===0||y===0||x===W-1||y===H-1?'#':'.'));set(m);return m.map(s=>s.join(''));}
const hline=(m,y,x1,x2,gaps=[])=>{for(let x=x1;x<=x2;x++)if(!gaps.includes(x))m[y][x]='#';};
const vline=(m,x,y1,y2,gaps=[])=>{for(let y=y1;y<=y2;y++)if(!gaps.includes(y))m[y][x]='#';};
export const CHAPTERS=[
 {title:'I · Shutter Yard',help:'Two relays control the north gate. The yard plaque says: mirror south, vane east. Use rotates a nearby relay.',start:Pos(2,10),walls:layout(m=>{vline(m,5,2,10,[4,8]);vline(m,10,2,10,[2,9]);hline(m,6,11,15,[13]);}),
  refuges:[Pos(2,10),Pos(7,7)], oil:[Pos(3,6),Pos(7,3),Pos(8,9),Pos(14,8),Pos(14,3)], people:[{id:'mina',name:'Mina',x:3,y:2}], threats:[Pos(8,5),Pos(14,5)],
  switches:[{id:'mirror',name:'Mirror relay',x:7,y:2,need:2},{id:'vane',name:'Vane relay',x:13,y:5,need:1}], gate:Pos(15,2)},
 {title:'II · The Flooded Works',help:'Open the west pump and then the east pump. Water blocks movement except the raised catwalk; the lower service walk stays dry.',start:Pos(2,10),walls:layout(m=>{for(let y=4;y<=8;y++)for(let x=6;x<=10;x++)m[y][x]='~';hline(m,3,2,14,[4,11]);vline(m,12,5,10,[6,10]);}),
  refuges:[Pos(2,10),Pos(7,10),Pos(14,8)], oil:[Pos(4,8),Pos(5,2),Pos(9,10),Pos(13,8),Pos(14,2)], people:[{id:'oren',name:'Oren',x:14,y:1}], threats:[Pos(8,10),Pos(13,6)],
  pumps:[{id:'west',name:'West pump',x:4,y:6},{id:'east',name:'East pump',x:13,y:6}],gate:Pos(15,10)},
 {title:'III · The Last Signal',help:'Rescue Nyra. The rooftop beacon needs at least two rescued people and 12 oil. The unlit stair offers a separate escape.',start:Pos(2,10),walls:layout(m=>{hline(m,4,1,13,[3,8,11]);hline(m,8,3,15,[5,9,13]);vline(m,7,5,7,[6]);vline(m,12,1,6,[3,5]);}),
  refuges:[Pos(2,10),Pos(5,6),Pos(12,2)],oil:[Pos(4,11),Pos(6,6),Pos(9,2),Pos(13,6),Pos(15,9)],people:[{id:'nyra',name:'Nyra',x:15,y:2}],threats:[Pos(8,6),Pos(13,7),Pos(5,2)],
  beacon:Pos(10,2),stair:Pos(15,11)}
];
const dir={up:[0,-1],left:[-1,0],down:[0,1],right:[1,0]}, cardinal=Object.values(dir);
export const names=['North','East','South','West'];
export const ENDINGS={
 beacon:{title:'The Beacon Holds',note:'Your flare brings the river crew through the blackout. The people you reached leave together; their lit lanterns become the district’s new watch.'},
 quiet:{title:'The Unlit Stair',note:'You keep the last flame covered and escape down the service stair. Nobody else can follow your signal tonight, but the spark survives.'},
 blown:{title:'The Lantern Goes Out',note:'The shadows overwhelm the crossing. Retry from the start of this region.'}
};
export function start(chapter=1,carry=[]){
 const g=CHAPTERS[chapter-1];if(!g)throw RangeError('Unknown crossing');
 return {chapter,g,p:{...g.start},oil:48,hp:5,turns:0,high:false,relays:{},pumps:[],picked:[],rescued:[...new Set(carry)],openingRescues:[...new Set(carry)],shadows:g.threats.map((p,i)=>({...p,seed:i,stun:0})),paid:0,status:'run',ending:null,message:g.help,events:[]};
}
export const inRefuge=(s,p=s.p)=>s.g.refuges.some(a=>near(a,p)<=1);
export const radius=s=>s.oil<=0?inRefuge(s)?2:0:s.high?4:2;
export function litTile(s,p){
 if(inRefuge(s,p))return true;
 if(near(s.p,p)>radius(s))return false;
 const dx=p.x-s.p.x,dy=p.y-s.p.y,n=Math.max(Math.abs(dx),Math.abs(dy));
 for(let i=1;i<n;i++)if(s.g.walls[Math.round(s.p.y+dy*i/n)]?.[Math.round(s.p.x+dx*i/n)]==='#')return false;
 return true;
}
export function walkable(s,p){
 const tile=s.g.walls[p.y]?.[p.x];
 return tile==='.' || tile==='~'&&p.y===6&&((p.x<=8&&s.pumps.includes('west'))||(p.x>=9&&s.pumps.includes('east')));
}
export function gateOpen(s){return (s.g.switches||[]).every(o=>s.relays[o.id]===o.need)&&(s.g.pumps||[]).every(o=>s.pumps.includes(o.id));}
export function objective(s){
 if(s.chapter===1)return 'Relays aligned: '+s.g.switches.filter(o=>s.relays[o.id]===o.need).length+'/2';
 if(s.chapter===2)return 'Pumps online: '+s.pumps.length+'/2';
 return 'Final choice: rooftop beacon or unlit stair';
}
function steer(s,e){
 const around=cardinal.map(([dx,dy])=>Pos(e.x+dx,e.y+dy)).filter(p=>walkable(s,p)&&!inRefuge(s,p));
 if(!around.length||e.stun>0)return e;
 if(s.high&&s.oil>0&&near(e,s.p)<=3)return around.sort((a,b)=>near(b,s.p)-near(a,s.p))[0];
 const seen=new Set([e.x+','+e.y]),queue=around.map(p=>[p,p]);
 for(let i=0;i<queue.length&&i<230;i++){
  const [p,first]=queue[i],k=p.x+','+p.y;if(seen.has(k))continue;
  seen.add(k);if(same(p,s.p))return first;
  for(const [dx,dy] of cardinal){const q=Pos(p.x+dx,p.y+dy);if(walkable(s,q)&&!inRefuge(s,q)&&!seen.has(q.x+','+q.y))queue.push([q,first]);}
 }
 return around.sort((a,b)=>near(a,s.p)-near(b,s.p))[0]||e;
}
function turn(s){
 s.turns++;
 s.oil=Math.max(0,Math.round((s.oil-(inRefuge(s) ? .13 : s.high ? 1.28 : .51))*100)/100);
 if(!s.oil&&!inRefuge(s)&&s.turns%3===0){s.hp--;s.events.push('hurt');s.message='Blackout pressure. Reach a refuge or recover oil.';}
 for(const e of s.shadows){
  if(e.stun>0){e.stun--;continue;}
  const rate=s.oil===0?1:s.chapter===3?2:3;
  if((s.turns+e.seed)%rate!==0)continue;
  const p=steer(s,e);e.x=p.x;e.y=p.y;
  if(same(e,s.p)&&!inRefuge(s)){s.hp--;e.stun=3;s.events.push('hurt');s.message='A shadow reached you. Bright light pushes it away; Flash can stun it.';}
 }
 if(s.hp<=0){s.hp=0;s.status='lost';s.ending='blown';s.events.push('lost');}
}
export function act(s,input){
 if(s.status!=='run')return s;
 s.events=[];
 if(input==='light'){s.high=!s.high;s.message=s.high?'Bright beam: repels nearby shadows but burns more oil.':'Dim beam: saves oil but shadows can approach.';s.events.push('switch');return s;}
 if(input==='flash'){
   if(s.oil<5){s.message='A flash needs five oil.';return s;}
   s.oil-=5;
   for(const e of s.shadows)if(near(e,s.p)<=3)e.stun=5;
   s.events.push('flash');s.message='The flare stunned shadows within three steps.';turn(s);return s;
 }
 if(input==='wait'){turn(s);return s;}
 if(input==='use'){
  const m=s.g.people.find(o=>near(o,s.p)<=1&&!s.rescued.includes(o.id));
  if(m){s.rescued.push(m.id);s.events.push('rescue');s.message=m.name+' is sheltered. Move on when ready.';turn(s);return s;}
  const relay=(s.g.switches||[]).find(o=>near(o,s.p)<=1);
  if(relay){s.relays[relay.id]=((s.relays[relay.id]||0)+1)%4;s.events.push('switch');s.message=relay.name+': '+names[s.relays[relay.id]]+(s.relays[relay.id]===relay.need?' · aligned.':'.');turn(s);return s;}
  const pump=(s.g.pumps||[]).find(o=>near(o,s.p)<=1&&!s.pumps.includes(o.id));
  if(pump){s.pumps.push(pump.id);s.events.push('switch');s.message=pump.name+' raised its section of catwalk.';turn(s);return s;}
  if(s.g.gate&&near(s.g.gate,s.p)<=1){
   if(gateOpen(s)){s.status='crossed';s.events.push('win');s.message='The crossing opens.';}
   else{s.message='The gate is shut. Complete the relay or pump objective.';}
   return s;
  }
  if(s.g.beacon&&near(s.g.beacon,s.p)<=1){
   if(s.rescued.length<2||s.oil<12){s.message='Beacon needs at least two rescued people and 12 oil.';return s;}
   s.oil-=12;s.paid=12;s.ending='beacon';s.status='won';s.events.push('win');return s;
  }
  if(s.g.stair&&near(s.g.stair,s.p)<=1){s.ending='quiet';s.status='won';s.events.push('win');return s;}
  s.message='Move beside a survivor, switch or exit to use it.';return s;
 }
 const d=dir[input]; if(!d)return s;
 const q=Pos(s.p.x+d[0],s.p.y+d[1]);
 if(!walkable(s,q)){s.message='Blocked. Look for a passage or raised catwalk.';return s;}
 s.p=q;
 const oil=s.g.oil.find(o=>same(o,s.p)&&!s.picked.some(k=>same(k,o)));
 if(oil){s.picked.push(oil);s.oil=Math.min(75,s.oil+23);s.events.push('oil');s.message='Oil recovered (+23, capped at 75).';}
 else if(inRefuge(s))s.message='Lit refuge: shadows cannot enter the lantern ring.';
 turn(s);return s;
}
export function path(s,goal){
 const seen=new Set(),q=[[s.p,[]]];
 for(let i=0;i<q.length&&i<5000;i++){
  const [p,m]=q[i],k=p.x+','+p.y;if(seen.has(k))continue;seen.add(k);
  if(same(p,goal))return m;
  for(const [name,[dx,dy]] of Object.entries(dir)){
   const n=Pos(p.x+dx,p.y+dy);if(walkable(s,n)&&!seen.has(n.x+','+n.y))q.push([n,[...m,name]]);
  }
 }
 return null;
}