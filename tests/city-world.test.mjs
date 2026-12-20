import{strict as a}from'node:assert';
import{fresh,step,crystals,gateReady,roof,flip,puzzle,trials,buildings,limit}from'../public/games/lityverse-city/world.mjs';
let p=fresh();
for(let i=0;i<240;i++)step(p,{x:1,z:0},0,false,1/60);
a.ok(p.x<limit+.001);
let b=buildings[0];p={...fresh(),x:b.x+b.w/2+.35,z:b.z};
for(let i=0;i<120;i++)step(p,{x:-1,z:0},0,false,1/60);
a.ok(p.x>=b.x+b.w/2+.3,'building collides from pedestrian height');
p=fresh();p.x=roof[0].x;p.z=roof[0].z;p.y=1.77;p.v=-1;step(p,{x:0,z:0},0,false,.02);a.equal(p.checkpoint,0,'course cannot complete under platforms');
for(const c of roof){p.x=c.x;p.z=c.z;p.y=c.y+.02;p.v=-1;p.on=false;step(p,{x:0,z:0},0,false,.02);}
a.equal(p.checkpoint,5);
a.equal(gateReady(p),false);
for(const c of crystals){p.x=c.x;p.z=c.z;p.y=0;step(p,{x:0,z:0},0,false,.02);}
a.equal(p.shards.size,5);
for(const t of trials)p.badges.add(t.id);
a.equal(gateReady(p),true);
const tiles=puzzle();a.equal(tiles.every(Boolean),false);a.deepEqual([0,2,4,7].reduce(flip,tiles),Array(9).fill(true));
p=fresh();let peak=0;for(let i=0;i<120;i++){step(p,{x:0,z:0},0,i===0,1/60);peak=Math.max(peak,p.y);}
a.ok(peak>2.3&&peak<2.8);a.equal(p.y,0);a.equal(p.on,true);
console.log('City simulation: boundaries, building collision, course, shards, seals, mirror solution & jump passed');
