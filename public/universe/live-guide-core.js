/* Released first-party media and verified silent NASA SVS visualizations; immutable UTC playback schedule. */
(function(){
'use strict';
const EPOCH=Date.UTC(2026,11,24);
const nasaMedia='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/';
const nasaSource='https://science.nasa.gov/svs/';
const space=[
 ['Cosmic Cycles: The Sun',639572,'a014313/Cosmic_Cycles-The_Sun_Concert_50mbps.webm','cosmic-cycles-1-the-sun/','cosmic-cycles-sun'],
 ['Cosmic Cycles: The Moon',618133,'a014320/MoonCosmicCycles_NoAudioH264.webm','cosmic-cycles-4-the-moon/','cosmic-cycles-moon'],
 ['Cosmic Cycles: Echoes of the Big Bang',947012,'a014323/Cosmic_Cycles-Echoes_of_the_Big_Bang_Concert_1080.webm','cosmic-cycles-7-echoes-of-the-big-bang/','cosmic-cycles-big-bang']
].map(([title,ms,file,slug,poster])=>({title,ms,src:nasaMedia+file,mp4:nasaMedia+file.replace(/\.webm$/,'.mp4'),page:nasaSource+slug,poster:"/universe/open-catalog/assets/"+poster+".jpg",kind:'Silent scientific visualization · no narration or soundtrack',credit:'NASA Goddard Scientific Visualization Studio',license:'https://science.nasa.gov/svs/svs-faq/',silent:true,external:true,width:1920,height:1080}));
const channels=Object.freeze([
 Object.freeze({id:'space',name:'Lityfied Space Visuals',type:'video',silent:true,programs:Object.freeze(space.filter(p=>p.ms>=600000&&p.width>=1280&&p.height>=720).map(Object.freeze))})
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
// Exact official, separately verified silent H.264 counterpart of each WebM.
// iOS/WebKit often cannot decode VP8 WebM reliably. Prefer smaller WebM where
// supported; at most one alternate rendition is tried. No UA claims of speed.
function sourceOrder(program,media,{userAgent='',platform='',maxTouchPoints=0}={}){
 if(!program?.mp4)return [program.src];
 const appleMobile=/iPad|iPhone|iPod/i.test(userAgent)||(platform==='MacIntel'&&maxTouchPoints>1);
 const safari=/Safari/i.test(userAgent)&&!/Chrome|Chromium|Edg|OPR|Android/i.test(userAgent);
 const webm=Boolean(media?.canPlayType?.('video/webm; codecs="vp8"'));
 const mp4=Boolean(media?.canPlayType?.('video/mp4; codecs="avc1.640028"'));
 return [...new Set((appleMobile||safari||!webm?[mp4&&program.mp4,webm&&program.src]:[program.src,mp4&&program.mp4]).filter(Boolean))];
}
const api=Object.freeze({EPOCH,channels,schedule,upcoming,makeClock,sourceOrder,MAX_RTT,MAX_AGE});
if(typeof module==='object'&&module.exports)module.exports=api;
else window.LityfiedLiveGuide=api;
})();
