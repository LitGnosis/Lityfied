'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const publicRoot=path.join(__dirname,'../public');
const {PROGRAMS,EPOCH,CYCLE,schedule}=require('../public/universe/utc-channel.js');
const js=fs.readFileSync(path.join(publicRoot,'universe/utc-channel.js'),'utf8');
const html=fs.readFileSync(path.join(publicRoot,'universe/tv.html'),'utf8');
assert.equal(CYCLE,113008);
assert.deepEqual(schedule(EPOCH),{index:0,elapsedMs:0,nextIndex:1,nextAt:EPOCH+34000});
assert.equal(schedule(EPOCH+33999).index,0);
assert.equal(schedule(EPOCH+34000).index,1);
assert.equal(schedule(EPOCH+53008).index,2);
assert.equal(schedule(EPOCH+CYCLE).index,0);
assert.equal(schedule(EPOCH-1).elapsedMs,59999);
assert.equal(schedule(EPOCH+24*3600000).elapsedMs,(24*3600000)%CYCLE-53008);
for(const p of PROGRAMS){
 for(const f of [p.src,p.poster,p.en,p.es])assert.ok(fs.statSync(path.join(publicRoot,f)).isFile(),f);
 for(const f of [p.en,p.es])assert.match(fs.readFileSync(path.join(publicRoot,f),'utf8'),/^WEBVTT/);
}
assert.match(html,/id="utc-channel-toggle"[^>]*aria-pressed="false"[^>]*hidden/);
assert.match(html,/recorded originals, not a live broadcast/);
assert.doesNotMatch(html.match(/<video id="utc-channel-player"[^>]+>/)[0],/\b(?:src|autoplay)=|\bautoplay\b/);
assert.match(html,/on-demand playlist, not a live broadcast/);
assert.doesNotMatch(fs.readFileSync(path.join(publicRoot,'universe/glowville-lanterns.html'),'utf8'),/utc-channel/);
assert.doesNotMatch(js,/\b(?:fetch|localStorage|sendBeacon|XMLHttpRequest)\b/);

class Node extends EventTarget {
 constructor(){super();this.hidden=true;}
 setAttribute(k,v){this[k]=v;}
}
const root=new Node(),button=new Node(),clock=new Node(),note=new Node(),status=new Node(),list=new Node(),video=new Node();
const get={'video':video,'#utc-channel-toggle':button,'#utc-channel-lineup':list,'#utc-channel-status':status,'#utc-channel-next':note,'#utc-channel-clock':clock};
root.querySelector=s=>get[s];video.querySelectorAll=()=>[...tracks];
const tracks=[];
Object.defineProperty(video,'textTracks',{get:()=>tracks.map(x=>({...x.track,language:x.srclang}))});
video.append=x=>tracks.push(x);
video.removeAttribute=k=>delete video[k];
video.load=()=>{};
video.play=()=>{ video.plays=(video.plays||0)+1;video.paused=false;return Promise.resolve(); };
video.pause=()=>{video.paused=true;};
video.readyState=4;video.duration=34000/1000;
const document=new Node();document.hidden=false;
document.getElementById=id=>id==='utc-channel'?root:null;
document.createElement=()=>{const n=new Node();n.track={mode:'disabled'};n.remove=()=>tracks.splice(tracks.indexOf(n),1);return n;};
let ms=EPOCH+29000,tick;class TestDate extends Date{static now(){return ms;}}
const window={setInterval(fn){tick=fn;}};
vm.runInNewContext(js,{window,document,Date:TestDate,Intl});
assert.equal(button.hidden,false);assert.equal(video.plays,undefined);
assert.match(note.textContent,/Now: The Borrowed Door/);
button.dispatchEvent(new Event('click'));
assert.equal(button['aria-pressed'],'true');assert.equal(video.src,PROGRAMS[0].src);assert.equal(video.currentTime,29);
assert.equal(tracks.length,2);
tracks[1].track.mode='showing';
ms=EPOCH+35250;tick();assert.equal(video.src,PROGRAMS[1].src);assert.equal(video.currentTime,1.25);
assert.equal(tracks.find(track=>track.srclang==='es').track.mode,'showing');
ms=EPOCH+CYCLE+1500;tick();assert.equal(video.src,PROGRAMS[0].src);assert.equal(video.currentTime,1.5);
video.error={code:4};video.dispatchEvent(new Event('error'));assert.equal(button['aria-pressed'],'false');
assert.match(status.textContent,/could not load/);assert.equal(video.src,undefined);
button.dispatchEvent(new Event('click'));assert.equal(button['aria-pressed'],'true');
button.dispatchEvent(new Event('click'));assert.equal(button['aria-pressed'],'false');assert.equal(video.src,undefined);
console.log('UTC playout: stable phase, actual same-origin clips and EN/ES captions, no autoplay, enter/mid-title sync, transition, wrapping, failure and leave; family path unchanged.');
