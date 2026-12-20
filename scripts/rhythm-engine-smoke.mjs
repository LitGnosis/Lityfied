import assert from 'node:assert/strict';
import * as e from '../public/games/rhythm-of-the-soul/score.mjs';
for(const chart of e.charts){
 const g=e.session(chart), blind=e.session(chart), p=e.session(chart,true);
 assert(p.notes.length<g.notes.length);
 assert(g.notes.some(n=>n.kind==='h')&&g.notes.some(n=>n.kind==='l')&&g.notes.some(n=>n.kind==='r'));
 const events=g.notes.flatMap(n=>[[n.at,n.lane,n.kind==='h'?'t':n.kind],...(n.kind==='h'?[[n.at+n.dur,n.lane,'release']]:[])]).sort((a,b)=>a[0]-b[0]);
 for(const [t,k,v] of events)assert(v==='release'?e.release(g,k,t):e.press(g,k,v,t));
 assert(e.finish(g).pass);assert.equal(e.finish(g).score,100);assert(!e.finish(blind).pass);
 const hold=chart.notes.find(n=>n.kind==='h'), early=e.session(chart);assert(e.press(early,hold.lane,'t',hold.at));assert(!e.release(early,hold.lane,hold.at+.01));assert(early.miss>0);
 console.log(chart.name,g.notes.length,'correct inputs clear at 100; no inputs fail at zero; early hold release rejected.');
}
assert.equal(e.calibration([6,5,7,4,45,3,2,20]),6);

for(const chart of e.charts){
 const levels=Object.keys(e.difficulties),sizes=levels.map(k=>e.session(chart,false,k).notes.length);
 assert(sizes.every((v,i)=>!i||v>sizes[i-1]));
 for(let i=1;i<levels.length;i++)assert(e.difficulties[levels[i-1]].window>e.difficulties[levels[i]].window);
 for(const k of levels){
  const g=e.session(chart,false,k);
  const events=g.notes.flatMap(n=>[[n.at,n.lane,n.kind==='h'?'t':n.kind],...(n.kind==='h'?[[n.at+n.dur,n.lane,'release']]:[])]).sort((a,b)=>a[0]-b[0]);
  for(const [t,l,v] of events)assert(v==='release'?e.release(g,l,t):e.press(g,l,v,t));
  assert.equal(e.finish(g).score,100);
 }
 console.log(chart.name,'four individually winnable charts',sizes.join('/'));
}
