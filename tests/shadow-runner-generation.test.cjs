const assert=require('node:assert/strict');
require('../public/universe/shadow-runner-generation.js');
let movers=0, platforms=0, combos=0, total=0, walls=0, pickups=new Set;
for(let s=0;s<100;s++)for(const roof of [false,true]){
 let prior=Infinity;
 for(let n=0;n<41;n++){
  const c=ShadowRunnerCourse.segment(s,n,roof);total++;
  assert.deepEqual(c,ShadowRunnerCourse.segment(s,n,roof));assert.equal(c.rooftop,roof);
  assert.equal(c.district,ShadowRunnerCourse.districts[n%6]);
  assert.ok(c.interval<=prior&&c.interval>=.68);prior=c.interval;assert.equal(c.rows.length,12);
  let lane=1;
  for(const [i,r] of c.rows.entries()){
   assert.ok(Math.abs(r.lane-lane)<=1&&r.lane>=0&&r.lane<=2);lane=r.lane;
   assert.ok('S.JDP'.includes(r.tiles[lane]));assert.equal(r.tiles.length,3);
   if(i%3===0)assert.equal(r.tiles[lane],'S');
   if(r.drifter){
    movers++;assert.equal(r.tiles[r.drifter.to],'M');assert.notEqual(r.drifter.from,lane);
    assert.notEqual(r.drifter.to,lane);assert.ok(r.drifter.lock>=.60);
   }
   if(r.tiles.includes('W')){walls++;assert.ok(roof&&n>=3&&i===6);assert.notEqual(lane,r.tiles.indexOf('W'));assert.notEqual(1,r.tiles.indexOf('W'));}
   if(r.platform){
    platforms++;assert.equal(r.tiles[r.platform.to],'P');assert.equal(r.platform.to,lane);
    assert.equal(r.tiles.split('').filter(t=>t==='G').length,2);assert.notEqual(r.platform.from,lane);
    assert.ok(r.platform.lock>=.64&&r.platform.lock<c.interval);
   }
   if(n>=2&&i%6===2&&(roof||i!==8)){combos++;assert.equal(r.tiles[lane],'D');const prev=c.rows[i-1];assert.equal(prev.tiles[prev.lane],'J');}
   if(r.pickup){assert.ok(ShadowRunnerCourse.powers.includes(r.pickup));assert.equal(r.tiles[lane],'S');pickups.add(r.pickup);}
  }
 }
}
assert.equal(pickups.size,6);
assert.equal(ShadowRunnerCourse.dailySeed('2026-12-20'),ShadowRunnerCourse.dailySeed('2026-12-20'));
assert.notEqual(ShadowRunnerCourse.dailySeed('2026-12-20'),ShadowRunnerCourse.dailySeed('2026-12-21'));
console.log({courses:total,rows:total*12,movers,platforms,combos,walls,pickups:[...pickups]});
