/* First-party released media only; immutable UTC playback schedule. */
(function(){
'use strict';
const EPOCH=Date.UTC(2026,11,24);
const prime=[
 {title:'The Programming — The Signal Beneath the Signal',ms:224833,src:'/universe/programming-episode-one/episode.mp4',poster:'/universe/programming-episode-one/poster.webp',en:'/universe/programming-episode-one/en.vtt',page:'/universe/watch-programming-episode-one.html',kind:'Motion-comic episode'},
 {title:'The Borrowed Door',ms:34000,src:'/universe/the-borrowed-door.mp4',poster:'/universe/studio-front/borrowed-door-poster.webp',en:'/universe/the-borrowed-door-en.vtt',es:'/universe/the-borrowed-door-es.vtt',page:'/universe/watch-borrowed-door.html',kind:'Micro-short'},
 {title:'Vespera and the Seventh Window',ms:60000,src:'/universe/friday-lore/vespera-and-the-seventh-window/short.mp4',poster:'/universe/friday-lore/vespera-and-the-seventh-window/poster.jpg',en:'/universe/friday-lore/vespera-and-the-seventh-window/en.vtt',es:'/universe/friday-lore/vespera-and-the-seventh-window/es.vtt',page:'/universe/watch-vespera-seventh-window.html',kind:'Illustrated lore short'},
 {title:'Lityfied Studio Ident',ms:19008,src:'/universe/lityfied-studio-ident.mp4',poster:'/universe/studio-front/ident.webp',en:'/universe/lityfied-studio-ident-en.vtt',es:'/universe/lityfied-studio-ident-es.vtt',page:'/universe/watch-studio-ident.html',kind:'Studio signature (instrumental)'}
];
const mindset=[
 {title:'Emotional Hostages vs. Inner Anchors',ms:68127,src:'https://litgnosis.com/podcast/audio/lit-words-week2-ep09.mp3?v=7bf2f7f0cda7abf9',kind:'Podcast audio'},
 {title:'Why Familiarity Feels Like Safety (Even When It Hurts)',ms:97672,src:'https://litgnosis.com/podcast/audio/lit-words-week2-ep08.mp3?v=c06ed4ef97326dd4',kind:'Podcast audio'},
 {title:'Shadow Work for Beginners: What Did I Add to the Story?',ms:666384,src:'https://litgnosis.com/podcast/audio/shadow-work-for-beginners-dec15-2026.mp3',kind:'Podcast audio'},
 {title:'A Boundary You Can Keep',ms:205322,src:'https://litgnosis.com/podcast/audio/a-boundary-you-can-keep-dec23-2026.mp3',kind:'Podcast audio'}
];
const channels=Object.freeze([
 Object.freeze({id:'prime',name:'Lityfied Prime',type:'video',programs:Object.freeze(prime.map(Object.freeze))}),
 Object.freeze({id:'mindset',name:'Lit Gnosis Mindset',type:'audio',programs:Object.freeze(mindset.map(Object.freeze))})
]);
function schedule(id,epochMs){
 const c=channels.find(x=>x.id===id);
 if(!c||!Number.isFinite(epochMs))throw new TypeError('Select a channel and a UTC timestamp.');
 const cycle=c.programs.reduce((sum,p)=>sum+p.ms,0),position=((epochMs-EPOCH)%cycle+cycle)%cycle;
 let offset=0;
 for(const [index,p] of c.programs.entries()){
  const end=offset+p.ms;
  if(position<end)return {index,elapsed:position-offset,remaining:end-position,nextAt:epochMs+end-position,program:p,next:c.programs[(index+1)%c.programs.length],cycle};
  offset=end;
 }
 throw new RangeError('Invalid channel position');
}
// Server timestamp is treated as the midpoint of a bounded request. Keep the
// estimate on the monotonic browser clock so changing the device wall clock
// cannot change the selected program while synchronization is valid.
const MAX_RTT=2500, MAX_AGE=180000;
function makeClock(monotonicNow,deviceNow){
 let anchor=null;
 function accept(epochMs,start,end){
  if(!Number.isSafeInteger(epochMs)||epochMs<Date.UTC(2000,0,1)||epochMs>=Date.UTC(2100,0,1)||![start,end].every(Number.isFinite)||end<start||end-start>MAX_RTT)return false;
  anchor={epochMs,mid:(start+end)/2,received:end};return true;
 }
 function read(){
  const now=monotonicNow();
  if(anchor&&Number.isFinite(now)&&now>=anchor.received&&now-anchor.received<=MAX_AGE)return {epochMs:anchor.epochMs+(now-anchor.mid),source:'server'};
  return {epochMs:deviceNow(),source:'device'};
 }
 return Object.freeze({accept,read});
}
function upcoming(id,epochMs,count=4){
 const c=channels.find(x=>x.id===id),current=schedule(id,epochMs);
 let time=current.nextAt;
 return Array.from({length:Math.max(0,Math.min(4,Number.isInteger(count)?count:0))},(_,i)=>{
  const program=c.programs[(current.index+i+1)%c.programs.length],start=time;
  time+=program.ms;
  return {program,start,end:time};
 });
}
const api=Object.freeze({EPOCH,channels,schedule,upcoming,makeClock,MAX_RTT,MAX_AGE});
if(typeof module==='object'&&module.exports)module.exports=api;
else window.LityfiedLiveGuide=api;
})();
