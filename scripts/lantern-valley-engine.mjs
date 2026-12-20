export const colors=['#e29739','#517bd0','#548c53'];
export const routes=[
 {name:'Daisy Lane',distance:740,theme:'daisy',rivals:[25.6,25],line:[0,1,2,1,0,2,1,2,0,1,0,2,1,2,0,1],types:['puddle','leaves','puddle','leaves'],step:42,from:74},
 {name:'Peach Orchard',distance:810,theme:'peach',rivals:[25.8,25.1],line:[1,2,1,0,2,1,0,1,2,0,2,1,0,1,2,0,1],types:['basket','leaves','basket','puddle'],step:44,from:67}
];
export const obstaclesFor=course=>{
 const r=routes[course];
 return r.line.map((lane,i)=>({lane,kind:r.types[i%r.types.length],z:r.from+i*r.step}));
};
export function seed(course=0){
 return {course,route:routes[course],obstacles:obstaclesFor(course),mode:'ready',time:0,lane:1,distance:0,height:0,velocity:0,slow:0,hops:0,moves:0,bumps:0,note:'',flash:0,
 rivals:[{name:'Bubbles',lane:0,distance:0,done:null},{name:'Sprout',lane:2,distance:0,done:null}],finish:null};
}
export function move(g,command){
 if(g.mode!=='running')return false;
 if(command==='left'||command==='right'){
  const to=Math.max(0,Math.min(2,g.lane+(command==='left'?-1:1)));
  if(to===g.lane)return false;
  g.lane=to;g.moves++;return true;
 }
 if(command==='jump'&&g.height===0){g.height=.001;g.velocity=5.4;g.hops++;g.moves++;return true}
 return false;
}
export function next(g,dt){
 if(g.mode!=='running')return;
 const old=g.distance,t=g.time;g.time+=dt;g.slow=Math.max(0,g.slow-dt);g.flash=Math.max(0,g.flash-dt);
 if(g.height||g.velocity){g.velocity-=12*dt;g.height=Math.max(0,g.height+g.velocity*dt);if(!g.height)g.velocity=0}
 g.distance=Math.min(g.route.distance,g.distance+(g.slow?12:31)*dt);
 for(const a of g.obstacles){
  if(a.z>old&&a.z<=g.distance&&a.lane===g.lane){
   if(g.height>.33){g.note='Nice hop!';g.flash=1.25}
   else {g.slow=1.56;g.bumps++;g.note='A little bump. You can keep going!';g.flash=1.45}
  }
 }
 for(let i=0;i<2;i++){
  const r=g.rivals[i];if(r.done!==null)continue;
  if(Math.floor(t/3.2)!==Math.floor(g.time/3.2))r.lane=((Math.floor(g.time/3.2)+(i?1:0))%3);
  r.distance=Math.min(g.route.distance,r.distance+(g.route.rivals[i]+.55*Math.sin(g.time*.6+i))*dt);
  if(r.distance===g.route.distance)r.done=g.time;
 }
 if(g.distance===g.route.distance){g.finish=g.time;g.mode='finished'}
}
export const place=g=>g.moves===0?null:1+g.rivals.filter(r=>r.done!==null&&r.done<(g.finish??g.time)).length;
