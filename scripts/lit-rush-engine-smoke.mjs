import assert from 'node:assert/strict';
import * as r from '../public/games/lit-rush/race.mjs';
const test=r.newRace();test.mode='running';
assert.equal(r.action(test,'jump'),true);assert.equal(r.action(test,'jump'),true);assert.equal(r.action(test,'jump'),false);
for(let i=0;i<120;i++)r.tick(test,.01);
assert.equal(test.player.jumps,0);assert(r.action(test,'slide'));
test.mode='paused';const time=test.t;r.tick(test,.1);assert.equal(time,test.t);
const gate=r.obstacles.find(o=>o.kind==='shortcut'), move=r.obstacles.find(o=>o.moved);
assert(r.laneAt(move,0)!==r.laneAt(move,3));
const boost=r.newRace();boost.mode='running';boost.player.z=gate.z-1;boost.player.lane=gate.lane;r.tick(boost,.05);
assert.equal(boost.player.shortcuts,1);assert(boost.player.boost>0);
const end=[];
for(const skilled of [false,true]){
 const g=r.newRace();g.mode='running';
 for(let i=0;g.mode!=='finished'&&i<6500;i++){
  if(skilled){
   const z=g.player.z,next=r.obstacles.find(o=>o.z>z&&o.z-z<15&&o.kind!=='shortcut'&&r.laneAt(o,g.t)===g.player.lane);
   if(next){
    const blocked=r.obstacles.filter(o=>o.z===next.z).map(o=>r.laneAt(o,g.t));
    const safe=[...r.lanes].sort((a,b)=>Math.abs(a-g.player.lane)-Math.abs(b-g.player.lane)).find(l=>!blocked.includes(l));
    if(safe!==undefined&&safe!==g.player.lane)r.action(g,safe<g.player.lane?'left':'right');
   }
  }
  r.tick(g,1/80);
 }
 assert.equal(g.mode,'finished');
 const rank=r.standings(g).indexOf(g.player)+1;assert(skilled?rank===1:rank>1);end.push({rank,time:g.t.toFixed(1),hits:g.player.crashes});
}
console.log(end,'Two full races, deterministic win and loss, pause, two jumps max, slide, dynamic barrier, and optional shortcut boost passed.');
