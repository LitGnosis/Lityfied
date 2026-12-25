import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const P=require('../public/universe/games/fog-drift/progress.js');
test('three circuits have real progressively faster speeds, tighter gates and veil pressure',()=>{
 assert.equal(P.COURSES.length,3);
 const [normal,hard,expert]=P.COURSES;
 assert.equal(normal.distance,2400);assert.deepEqual([normal.gap,normal.cruise,normal.boostSpeed,normal.barrierEvery],[22,42,69,5]);
 for(const [a,b] of [[normal,hard],[hard,expert]]){
  assert.ok(b.distance>a.distance&&b.gap<a.gap&&b.cruise>a.cruise&&b.boostSpeed>a.boostSpeed&&b.offFog>a.offFog&&b.drain>a.drain&&b.clearFog<a.clearFog&&b.barrierEvery<a.barrierEvery);
  const n=24;let barriers=0;for(let i=0;i<n;i++){const o=P.obstacle(b,35+i*b.gap);assert.ok(Math.abs(o.lane)<=1);if(o.type==='barrier')barriers++}
  assert.equal(barriers,Math.floor(n/b.barrierEvery));
 }
});
test('checkpoints identify actual distance progress, not an elapsed-time decoration',()=>{
 for(const c of P.COURSES)for(let i=0;i<=4;i++){const d=c.distance*i/4;assert.equal(P.checkpoint(d,c),i);if(i>0)assert.equal(P.checkpoint(d-1,c),i-1)}
});
test('real results store maxima per circuit; only a completed circuit can record a clear time',()=>{
 let r=P.result({},'night',{score:475,distance:810.5,time:25,cleared:false,chain:4});
 assert.equal(r.newBest,true);assert.deepEqual(r.records.night,{score:475,distance:810,fastest:null,clears:0,chain:4});
 r=P.result(r.records,'night',{score:200,distance:220,time:4,cleared:true,chain:1});
 assert.deepEqual(r.records.night,{score:475,distance:810,fastest:null,clears:0,chain:4});
 r=P.result(r.records,'night',{score:2600,distance:2400,time:61.22,cleared:true,chain:8});
 assert.equal(r.newTime,true);assert.equal(r.records.night.fastest,61.22);assert.equal(r.records.night.clears,1);
 r=P.result(r.records,'night',{score:1200,distance:2400,time:58.9,cleared:true,chain:6});
 assert.deepEqual(r.records.night,{score:2600,distance:2400,fastest:58.9,clears:2,chain:8});
 r=P.result(r.records,'veil',{score:120,distance:60,time:3,cleared:false,chain:2});
 assert.equal(r.records.night.score,2600);assert.equal(r.records.veil.score,120);
 assert.deepEqual(P.deserialize(P.serialize(r.records)),r.records);
});
test('malformed or forged stored data fails bounded and no unrelated key is retained',()=>{
 for(const input of [null,'bad','{}','{"version":0,"records":{}}','x'.repeat(4097)])assert.equal(P.deserialize(input),null);
 const repaired=P.sanitize({night:{score:Infinity,distance:50000,fastest:-1,clears:10,chain:999},mirage:{score:-1,distance:100,fastest:2,clears:6,chain:NaN},profile:{name:'not retained'}});
 assert.deepEqual(repaired,{night:{score:0,distance:2400,fastest:null,clears:10,chain:9},mirage:{score:0,distance:100,fastest:null,clears:0,chain:1}});
 assert.equal(P.clock(61.22),'1:01.2');
});
