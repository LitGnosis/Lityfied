// Bounded, private in-process invitation state. No accounts, chat, telemetry or storage.
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
export const TITLES=Object.freeze({
 'programming-episode-one':224.833333,
 'borrowed-door':34,
 'vespera-seventh-window':60
});
export const PARTY_CAPACITY=12,PARTY_TTL_MS=20*60*1000,PARTY_WAIT_MS=180000,PARTY_IDLE_MS=30000;
const RATE_MS=250,END_MS=30000;
const code=()=>randomBytes(18).toString('base64url'),token=()=>randomBytes(32).toString('base64url');
const validCode=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{24}$/.test(x);
const validToken=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x);
const digest=x=>createHash('sha256').update(x).digest();
const isObject=x=>x&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>isObject(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const reply=(status,body)=>({status,body}),fail=(status,error)=>reply(status,{error});
function seat(secret,now){return {secret:digest(secret),seen:now,seq:-1,requestAt:null}}
const current=(room,now)=>Math.max(0,Math.min(room.duration,room.position+(room.playing?Math.max(0,now-room.changedAt)/1000:0)));
function freeze(room,now,position=current(room,now)){
 room.position=position;room.changedAt=now;room.playing=false;
}
function close(room,now){if(room.phase==='closed')return;freeze(room,now);room.phase='closed';room.endedAt=now;room.revision++}
function state(room,index,now){
 return {phase:room.phase,title:room.title,duration:room.duration,role:index===0?'host':'guest',guestJoined:room.seats.length===2,
 position:current(room,now),playing:room.playing,serverNow:now,revision:room.revision};
}
export function createWatchPartyStore({clock=Date.now,capacity=PARTY_CAPACITY}={}){
 const rooms=new Map();let burstAt=null,burst=0,joinBurstAt=null,joinBurst=0;
 function clean(now){for(const [id,r] of rooms){
  if(now-r.created>=PARTY_TTL_MS||(r.phase==='waiting'&&now-r.created>=PARTY_WAIT_MS)||(r.endedAt!==null&&now-r.endedAt>=END_MS))rooms.delete(id);
 }}
 function refresh(r,now){
  if(r.phase==='active'&&r.seats.some(p=>now-p.seen>PARTY_IDLE_MS)){close(r,now);return}
  if(r.playing&&current(r,now)>=r.duration){freeze(r,now,r.duration);r.revision++}
 }
 function handle(body,auth){
  const now=clock();clean(now);
  if(!isObject(body)||typeof body.action!=='string')return fail(400,'Invalid request.');
  if(body.action==='status')return exact(body,['action'])?reply(200,{available:true}):fail(400,'Invalid request.');
  if(body.action==='create'){
   if(!exact(body,['action','title'])||typeof body.title!=='string'||!Object.hasOwn(TITLES,body.title))return fail(400,'Choose an available released film.');
   if(rooms.size>=capacity)return fail(503,'Invitation capacity reached. Try later.');
   if(burstAt===null||now-burstAt>=10000){burstAt=now;burst=0}
   if(++burst>4)return fail(429,'Room creation temporarily limited.');
   let id=code();while(rooms.has(id))id=code();
   const secret=token(),r={title:body.title,duration:TITLES[body.title],phase:'waiting',created:now,endedAt:null,seats:[seat(secret,now)],position:0,playing:false,changedAt:now,revision:0};
   rooms.set(id,r);
   return reply(200,{room:id,token:secret,state:state(r,0,now)});
  }
  if(!validCode(body.room))return fail(400,'Invalid invitation code.');
  const r=rooms.get(body.room);
  if(body.action==='join'){
   if(!exact(body,['action','room']))return fail(400,'Invalid request.');
   if(joinBurstAt===null||now-joinBurstAt>=10000){joinBurstAt=now;joinBurst=0}
   if(++joinBurst>24)return fail(429,'Join attempts temporarily limited.');
   if(!r||r.phase!=='waiting'||r.seats.length!==1)return fail(404,'Invitation unavailable.');
   // A waiting host must have remained present; an abandoned invitation cannot be resumed.
   if(now-r.seats[0].seen>PARTY_IDLE_MS){close(r,now);return fail(404,'Invitation unavailable.')}
   const secret=token();r.seats.push(seat(secret,now));r.phase='active';r.changedAt=now;r.revision++;
   return reply(200,{room:body.room,token:secret,state:state(r,1,now)});
  }
  if(!r||!validToken(auth))return fail(404,'Room unavailable.');
  const hashed=digest(auth),index=r.seats.findIndex(s=>timingSafeEqual(hashed,s.secret));
  if(index<0)return fail(404,'Room unavailable.');
  const person=r.seats[index];
  if(body.action==='leave'){
   if(!exact(body,['action','room']))return fail(400,'Invalid request.');
   close(r,now);return reply(200,{state:state(r,index,now)});
  }
  if(body.action==='poll'){
   if(!exact(body,['action','room','seq']))return fail(400,'Invalid request.');
  }else if(body.action==='control'){
   const keys=body.op==='seek'?['action','room','seq','op','position']:['action','room','seq','op'];
   if(!exact(body,keys)||!['play','pause','seek'].includes(body.op)||(body.op==='seek'&&(!Number.isFinite(body.position)||body.position<0||body.position>r.duration)))return fail(400,'Invalid playback control.');
   if(index!==0)return fail(403,'Only the host controls shared playback.');
  }else return fail(400,'Invalid request.');
  if(!Number.isSafeInteger(body.seq)||body.seq<0||body.seq>1e8)return fail(400,'Invalid sequence.');
  if(person.requestAt!==null&&now-person.requestAt<RATE_MS)return fail(429,'Requests too frequent.');
  if(body.seq<=person.seq)return fail(409,'Stale request.');
  refresh(r,now);person.seq=body.seq;person.requestAt=now;person.seen=now;
  if(body.action==='control'){
   if(r.phase!=='active')return fail(409,'A friend must join before shared playback.');
   const position=current(r,now);
   if(body.op==='play'){r.position=position>=r.duration?0:position;r.playing=true;r.changedAt=now;}
   else if(body.op==='pause')freeze(r,now,position);
   else {r.position=body.position;r.changedAt=now;if(r.position>=r.duration)r.playing=false;}
   r.revision++;
  }
  return reply(200,{state:state(r,index,now)});
 }
 return {handle,roomCount:()=>rooms.size};
}
