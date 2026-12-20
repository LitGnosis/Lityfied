export const distance=1400;
export const lanes=[-1,0,1];
export const rivals=[{name:'Cipher-9',color:'#6ddbf0',pace:33.3},{name:'Vespera',color:'#e49afb',pace:34.2},{name:'Lantern',color:'#fba968',pace:32.5}];
const blocks=['crate','beam','rift'];
export function track(){
 const rows=[];
 for(let i=0,z=105;z<distance-22;i++,z+=46-(i%3)*3){
  const lane=lanes[(i*5+1)%3], kind=blocks[i%3];
  rows.push({z,lane,kind,moved:i%5===4});
  if(i%4===1)rows.push({z,lane:lanes[(i+2)%3],kind:blocks[(i+1)%3],moved:false});
  if(i%4===2)rows.push({z:z+21,lane:lanes[(i+2)%3],kind:'shortcut'});
 }
 return rows;
}
export const obstacles=track();
export const laneAt=(row,t)=>row.moved?lanes[(lanes.indexOf(row.lane)+Math.floor(t/2.5))%3]:row.lane;
export const shift=(p,d)=>Math.max(-1,Math.min(1,p+d));
export function newRace(){
 return {mode:'ready',t:0,player:{name:'You',color:'#ffdf85',lane:0,z:0,h:0,v:0,jumps:0,slide:0,boost:0,slow:0,done:null,crashes:0,shortcuts:0},cpus:rivals.map((r,i)=>({...r,lane:lanes[i],z:0,h:0,done:null,cool:0})),hit:'',hint:0};
}
export function action(g,what){
 if(g.mode!=='running'||g.player.done!==null)return false;
 const p=g.player;
 if(what==='left'||what==='right'){p.lane=shift(p.lane,what==='left'?-1:1);return true}
 if(what==='jump'&&p.jumps<2){
  p.jumps++;p.h=Math.max(p.h,.025);p.v=p.jumps===1?7.2:6.4;p.slide=0;return true;
 }
 if(what==='slide'&&p.h<.14&&!p.slide){p.slide=.81;return true}
 return false;
}
export function standings(g){
 return [g.player,...g.cpus].slice().sort((a,b)=>a.done!==null&&b.done!==null?a.done-b.done:a.done!==null?-1:b.done!==null?1:b.z-a.z);
}
function cross(a,b,z){return a<z&&z<=b}
export function tick(g,dt){
 if(g.mode!=='running')return;
 const p=g.player, t0=g.t;g.t+=dt;g.hint=Math.max(0,g.hint-dt);
 const old=p.z;
 if(p.h||p.v){
  p.v-=15*dt;p.h=Math.max(0,p.h+p.v*dt);
  if(p.h===0){p.jumps=0;p.v=0}
 }
 for(const key of ['boost','slow','slide'])p[key]=Math.max(0,p[key]-dt);
 const speed=p.slow?18:p.boost?53:p.slide?32:39;
 p.z=Math.min(distance,p.z+speed*dt);
 for(const row of obstacles){
  if(!cross(old,p.z,row.z)||p.lane!==laneAt(row,g.t))continue;
  if(row.kind==='shortcut'){p.boost=2.15;p.slow=0;p.shortcuts++;g.hit='Shortcut! Speed boost.';g.hint=2;continue}
  const safe=row.kind==='beam'?p.slide>0:row.kind==='rift'?p.h>1.05:p.h>.55;
  if(!safe){p.slow=1.1;p.boost=0;p.crashes++;g.hit=row.kind==='beam'?'Hit the beam. Slide below the next one.':row.kind==='rift'?'Hit a rift. Jump high or change lanes.':'Hit a crate. Jump or change lanes.';g.hint=2.2}
 }
 for(let i=0;i<g.cpus.length;i++){
  const r=g.cpus[i];if(r.done!==null)continue;
  const before=r.z;
  r.cool=Math.max(0,r.cool-dt);r.z=Math.min(distance,r.z+(r.pace+2.15*Math.sin(g.t*.72+i*1.3)-(r.cool?7:0))*dt);
  if(Math.floor(t0/1.35)!==Math.floor(g.t/1.35))r.lane=lanes[(i+Math.floor(g.t/1.35))%3];
  for(const row of obstacles){if(cross(before,r.z,row.z)&&r.lane===laneAt(row,g.t)&&row.kind!=='shortcut'&&(Math.floor(row.z/5)+i)%4===0)r.cool=.75}
  if(r.z>=distance)r.done=g.t+(i+1)*.00001;
 }
 if(p.z>=distance){p.done=g.t;g.mode='finished';g.hit='';g.hint=0}
}
