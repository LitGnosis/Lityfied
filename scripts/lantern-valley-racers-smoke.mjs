import assert from 'node:assert/strict';
import {move,next,place,routes,seed} from './lantern-valley-engine.mjs';
for(const [course,route] of routes.entries()){
 const good=seed(course),rough=seed(course);
 for(const [g,skilled] of [[good,true],[rough,false]]){
  assert(!move(g,'jump'));
  g.mode='running';
  if(skilled){assert(move(g,'jump'));assert(!move(g,'jump'))}
  for(let i=0;i<5000&&g.mode==='running';i++){
   if(skilled&&g.obstacles.some(o=>o.lane===g.lane&&o.z>g.distance&&o.z<g.distance+13))move(g,g.lane===0?'right':'left');
   next(g,.02);
  }
  assert.equal(g.distance,route.distance);
  assert.equal(g.mode,'finished');
  assert(skilled?place(g)===1:place(g)===null);
 }
 assert(good.bumps<rough.bumps);
 console.log(route.name,'both guided first-place and bumpy finish; no automatic first place');
}
