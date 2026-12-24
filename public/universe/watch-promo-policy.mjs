// First-party static house card policy, device-tab only. No external network,
// ad SDK, user profile, film history, paid impression, or tracking pixel.
export const KEY='lityfied.watch.house-promo.v1';
export const GRACE_SECONDS=90,FREQUENCY_SECONDS=480,MAX_WATCH_SECONDS=86400;
export const RELEASED=Object.freeze({
 'borrowed-door':Object.freeze({mp4:'/universe/the-borrowed-door.mp4',manifest:'/universe/hls/borrowed-door/master.m3u8'}),
 'vespera-seventh-window':Object.freeze({mp4:'/universe/friday-lore/vespera-and-the-seventh-window/short.mp4'}),
 'programming-episode-one':Object.freeze({mp4:'/universe/programming-episode-one/episode.mp4'})
});
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const whole=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
export function startState(){return {version:1,consent:true,watch:0,next:GRACE_SECONDS,offers:0,views:0,clicks:0}}
export function readState(raw){
 if(typeof raw!=='string'||raw.length>2048)return null;
 try{
  const v=JSON.parse(raw);
  if(v?.version!==1||v.consent!==true||!finite(v.watch,0,MAX_WATCH_SECONDS)||!finite(v.next,GRACE_SECONDS,MAX_WATCH_SECONDS+FREQUENCY_SECONDS)||!whole(v.offers,0,181)||!whole(v.views,0,v.offers)||!whole(v.clicks,0,v.offers))return null;
  if(v.offers===0&&v.next!==GRACE_SECONDS||v.offers>0&&v.next<GRACE_SECONDS+FREQUENCY_SECONDS)return null;
  return {version:1,consent:true,watch:v.watch,next:v.next,offers:v.offers,views:v.views,clicks:v.clicks};
 }catch{return null}
}
function samePath(raw,origin,path){
 try{const u=new URL(raw,origin);return u.origin===origin&&u.pathname===path&&!u.search&&!u.hash&&!u.username&&!u.password}catch{return false}
}
export function eligibleTitle({origin,slug,direct,src,hlsSelected=false,manifest=''}){
 if(!Object.hasOwn(RELEASED,slug)||!src||!direct)return null;
 const t=RELEASED[slug];
 if(!samePath(direct,origin,t.mp4))return null;
 if(samePath(src,origin,t.mp4))return slug;
 // Native HLS or the incumbent theater's locally created MediaSource only when
 // its exact selected first-party program and exact allowlisted manifest match.
 if(hlsSelected&&t.manifest&&samePath(manifest,origin,t.manifest)){
  if(samePath(src,origin,t.manifest))return slug;
  try{const u=new URL(src);if(u.protocol==='blob:'&&u.origin===origin&&!u.hash&&!u.search)return slug}catch{}
 }
 return null;
}
// Each accepted increment is bounded by both visible real elapsed time and
// actual media advance / rate. Seeking, hidden/pause/stall and source switches
// break the continuity. Large scheduling gaps never count retroactively.
export function watchDelta(previous,current){
 if(!previous?.valid||!current?.valid||!previous.source||current.source!==previous.source||previous.rate!==current.rate)return 0;
 const elapsed=(current.at-previous.at)/1000,advance=current.media-previous.media,rate=current.rate;
 if(!finite(elapsed,0.02,2)||!finite(rate,.25,4)||!finite(advance,0.001,elapsed*rate+.35))return 0;
 return Math.min(elapsed,advance/rate);
}
export function addWatch(state,seconds){
 if(!state?.consent||!finite(seconds,0,2))return state;
 return {...state,watch:Math.min(MAX_WATCH_SECONDS,state.watch+seconds)};
}
export const due=state=>Boolean(state?.consent&&state.watch>=state.next&&state.offers<181);
export function recordOffer(state){
 if(!due(state))return state;
 return {...state,next:state.watch+FREQUENCY_SECONDS,offers:state.offers+1};
}
export function recordView(state){
 return state?.consent&&state.views<state.offers?{...state,views:state.views+1}:state;
}
export function recordClick(state){
 return state?.consent&&state.clicks<state.offers?{...state,clicks:state.clicks+1}:state;
}

// Two explicit first-party house offers rotate without individualized targeting.
const CREATIVE=Object.freeze([Object.freeze({title:'Nice Gets Played, Lit Gets Respected',copy:'Explore Joey Sosa’s book about boundaries, awareness and self-respect. See available editions in the official bookstore.',href:'/books',action:'Explore the book'}),Object.freeze({title:'Tell your story with Lityfied Studio',copy:'Discuss eligible creator and sponsor opportunities with the studio. Requests and rights are reviewed before any programming or placement is approved.',href:'/watch/advertise',action:'Explore sponsor and creator inquiries'})]);
export function houseCreative(offers){return Number.isInteger(offers)&&offers>=0&&offers<181?CREATIVE[offers%CREATIVE.length]:null;}
