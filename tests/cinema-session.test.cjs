'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(require('node:path').join(__dirname,'../public/universe/cinema-player.js'),'utf8');
test('MediaSession only claims on explicit playback; safe action routing and cleanup',()=>{
 const actions=new Map(),positions=[];const api={metadata:null,playbackState:'none',setActionHandler:(key,fn)=>actions.set(key,fn),setPositionState:value=>positions.push(value)};
 const window={MediaMetadata:class{constructor(data){Object.assign(this,data)}}};
 vm.runInNewContext(code,{window,navigator:{mediaSession:api}});
 const video={paused:false,currentTime:5,duration:34,playbackRate:1};let played=0,paused=0,previous=0,next=0;
 const session=window.createCinemaSession(video,{play:()=>played++,pause:()=>paused++,previous:()=>previous++,next:()=>next++});
 assert.equal(api.metadata,null);assert.equal(actions.size,0);
 assert.equal(session.claim('The Borrowed Door',false,true),true);
 assert.equal(api.metadata.title,'The Borrowed Door');assert.equal(api.metadata.artist,'Lityfied Studio');assert.equal(api.playbackState,'playing');
 assert.equal(actions.get('previoustrack'),null);actions.get('nexttrack')();assert.equal(next,1);
 actions.get('play')();actions.get('pause')();assert.equal(played,1);assert.equal(paused,1);
 actions.get('seekbackward')({seekOffset:50});assert.equal(video.currentTime,0);
 actions.get('seekforward')({seekOffset:200});assert.equal(video.currentTime,34);
 actions.get('seekto')({seekTime:10});assert.equal(video.currentTime,10);
 actions.get('seekto')({seekTime:Infinity});assert.equal(video.currentTime,10);
 video.paused=true;session.state();assert.equal(api.playbackState,'paused');assert.equal(positions.at(-1).position,10);
 session.clear();assert.equal(api.metadata,null);assert.equal(api.playbackState,'none');assert.ok([...actions.values()].every(v=>v===null));assert.equal(previous,0);
});
test('unsupported browser media actions fail harmlessly without any playback request',()=>{
 const window={};vm.runInNewContext(code,{window,navigator:{}});
 const session=window.createCinemaSession({},{play:()=>assert.fail('must not play')});
 assert.equal(session.claim('x'),false);assert.doesNotThrow(()=>session.state());assert.doesNotThrow(()=>session.clear());
});
