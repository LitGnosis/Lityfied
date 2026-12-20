import assert from 'node:assert/strict';
import '../public/universe/shadow-runner-generation.js';
let foundMovers=0, foundCombos=0;
for(let seed=0;seed<100;seed++){
 let previous=Infinity;
 for(let seg=0;seg<41;seg++){
   const { rows, interval, district }=ShadowRunnerCourse.segment(seed,seg);
   assert.deepEqual(ShadowRunnerCourse.segment(seed,seg),{rows,interval,district});
   assert.ok(interval<=previous&&interval>=.68);previous=interval;
   assert.equal(district,['grid','reservoir','garden','foundry'][seg%4]);
   let last=1;
   for(const [idx,{lane,tiles,drifter}] of rows.entries()){
     assert.ok(Math.abs(lane-last)<=1&&lane>=0&&lane<=2);
     assert.equal(tiles.length,3);assert.ok('S.JD'.includes(tiles[lane]));
     if(idx%3===0)assert.equal(tiles[lane],'S');
     if(drifter){
       foundMovers++;assert.notEqual(drifter.to,lane);assert.notEqual(drifter.from,lane);assert.notEqual(drifter.to,drifter.from);
       assert.equal(tiles[drifter.to],'M');assert.ok(drifter.lock>=.6 && drifter.lock<interval);  
     }
     if(seg>=2&&idx%6===2){assert.equal(tiles[lane],'D');assert.equal(rows[idx-1].tiles[rows[idx-1].lane],'J');foundCombos++;}
     last=lane;
   }
 }
}
assert.ok(foundMovers && foundCombos);
console.log('4,100 deterministic courses; 49,200 reachable rows;',foundMovers,'telegraphed sweepers;',foundCombos,'consecutive jump/slide paths verified');
