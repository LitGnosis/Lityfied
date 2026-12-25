'use strict';
// Original, deterministic, solo circuit rules and device-local records.
(() => {
 const COURSES=Object.freeze([
   Object.freeze({id:'night',name:'Night Circuit',label:'Normal',distance:2400,gap:22,barrierEvery:5,cruise:42,boostSpeed:69,drain:24,offFog:18,slowFog:7,clearFog:3,lanes:Object.freeze([0,-.48,.48,-.22,.25])}),
   Object.freeze({id:'mirage',name:'Mirage Loop',label:'Hard',distance:2800,gap:19,barrierEvery:4,cruise:46,boostSpeed:72,drain:27,offFog:21,slowFog:8,clearFog:2,lanes:Object.freeze([0,.57,-.55,.25,-.3,.65,-.62])}),
   Object.freeze({id:'veil',name:'Veil Breaker',label:'Expert',distance:3200,gap:17,barrierEvery:3,cruise:50,boostSpeed:76,drain:30,offFog:24,slowFog:10,clearFog:1,lanes:Object.freeze([0,-.65,.62,-.45,.48,.08,.7,-.7])})
 ]);
 const STORAGE_KEY='lityfied.fog-drift.records.v1', ZERO=Object.freeze({score:0,distance:0,fastest:null,clears:0,chain:1});
 const bounded=(n,max)=>Number.isFinite(n)&&n>=0?Math.min(max,Math.floor(n)):0;
 const validTime=(n)=>Number.isFinite(n)&&n>0&&n<=86400?Math.round(n*100)/100:null;
 const courseFor=id=>COURSES.find(c=>c.id===id)||COURSES[0];
 function sanitize(value){
  const records={};
  for(const course of COURSES){
   const v=value&&typeof value==='object'&&Object.prototype.hasOwnProperty.call(value,course.id)?value[course.id]:null;
   if(!v||typeof v!=='object')continue;
   const clears=bounded(v.clears,100000),distance=bounded(v.distance,course.distance);
   records[course.id]={score:bounded(v.score,100000000),distance,fastest:clears>0&&distance===course.distance?validTime(v.fastest):null,clears:distance===course.distance?clears:0,chain:Math.max(1,bounded(v.chain,9))};
  }
  return records;
 }
 function deserialize(raw){
  if(typeof raw!=='string'||raw.length>4096)return null;
  try{const data=JSON.parse(raw);return data&&data.version===1&&data.records&&typeof data.records==='object'?sanitize(data.records):null;}catch{return null}
 }
 const serialize=records=>JSON.stringify({version:1,records:sanitize(records)});
 function result(records,courseId,run){
  const course=courseFor(courseId),clean=sanitize(records),prior=clean[course.id]||ZERO;
  const distance=bounded(run.distance,course.distance),score=bounded(run.score,100000000),chain=Math.max(1,bounded(run.chain,9));
  const time=run.cleared===true&&distance===course.distance?validTime(run.time):null;
  const next={score:Math.max(prior.score,score),distance:Math.max(prior.distance,distance),fastest:time===null?prior.fastest:prior.fastest===null?time:Math.min(prior.fastest,time),clears:Math.min(100000,prior.clears+(time===null?0:1)),chain:Math.max(prior.chain,chain)};
  return {records:{...clean,[course.id]:next},newBest:score>prior.score,newDistance:distance>prior.distance,newTime:time!==null&&(prior.fastest===null||time<prior.fastest)};
 }
 const checkpoint=(distance,course)=>Math.min(4,Math.max(0,Math.floor(distance/(course.distance/4))));
 function obstacle(course,z){
  const n=Math.max(0,Math.round((z-35)/course.gap));
  return {z,lane:course.lanes[n%course.lanes.length],type:n%course.barrierEvery===course.barrierEvery-1?'barrier':'shard',hit:false};
 }
 const clock=n=>n===null?'—':Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')+'.'+String(Math.floor(n*10)%10);
 const api=Object.freeze({COURSES,STORAGE_KEY,ZERO,courseFor,sanitize,deserialize,serialize,result,checkpoint,obstacle,clock});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else globalThis.FogDriftProgress=api;
})();
