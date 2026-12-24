// Original bounded, ephemeral two-player authoritative arena. No DB, accounts, telemetry, chat, external signaling.
import {randomBytes, createHash, timingSafeEqual} from 'node:crypto';
export const W=960,H=640,DURATION=60,CAPACITY=12;
const TICK=1/30,TTL=180000,DISCONNECT=12000,WAIT=120000,INPUT_STALE=700;
const code=()=>randomBytes(18).toString('base64url'),token=()=>randomBytes(32).toString('base64url');
const validCode=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{24}$/.test(x);
const validToken=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x);
const digest=x=>createHash('sha256').update(x).digest();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const norm=(x,y)=>{let d=Math.max(1,Math.hypot(x,y));return [x/d,y/d]};
const radius=a=>13+Math.min(52,Math.sqrt(Math.max(0,a.aura))*3.5);
function makeSeat(x,y,t,now){return {auth:digest(t),seen:now,lastRequest:0,lastSeq:-1,input:{x:0,y:0,dodge:false},x,y,aura:12,score:0,cooldown:0,dash:0,shield:0,dx:1,dy:0}}
function makeOrb(rng){return {x:32+rng()*(W-64),y:32+rng()*(H-64),value:rng()<.13?3:1}}
function validObject(o,allowed){return o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k))}
function response(status,body){return {status,body}}
function err(status,message){return response(status,{error:message})}
export function createRoomStore({clock=Date.now,rng=Math.random,capacity=CAPACITY}={}){
 const rooms=new Map();let lastCreated=0,createCount=0;
 function clean(now){for(const [id,r] of rooms){
  if(now-r.created>TTL || (r.phase==='waiting'&&now-r.created>WAIT) || (r.endedAt&&now-r.endedAt>30000))rooms.delete(id);
 }}
 function advance(r,now){
  if(r.phase!=='playing')return;
  // If either participant stops polling, freeze rather than permit another player's unattended points.
  if(r.players.some(p=>now-p.seen>DISCONNECT)){r.phase='disconnected';r.endedAt=now;return}
  // Integrate only a bounded interval, with each tick's actual time. A slow
  // response must not retroactively discard movement that was fresh earlier
  // in that interval; it must still cease after the 700ms input lease.
  const frameStart=r.lastTick-r.carry*1000;
  const elapsed=clamp((now-r.lastTick)/1000,0,.5);r.carry+=elapsed;r.lastTick=now;
  let ticks=0;
  while(r.carry>=TICK&&ticks<15&&r.phase==='playing'){
   r.carry-=TICK;ticks++;const tickTime=frameStart+ticks*TICK*1000;
   for(const p of r.players){
    p.cooldown=Math.max(0,p.cooldown-TICK);p.dash=Math.max(0,p.dash-TICK);p.shield=Math.max(0,p.shield-TICK);
    let {x,y,dodge}=p.input;
    if(tickTime-p.seen>INPUT_STALE){x=0;y=0;dodge=false}
    if(Math.hypot(x,y)>.02){[p.dx,p.dy]=norm(x,y)}
    if(dodge&&p.cooldown<=0){p.dash=.22;p.shield=Math.max(p.shield,.35);p.cooldown=2.5}
    p.input.dodge=false;
    const speed=(p.dash>0?440:145)/(1+Math.max(0,p.aura-12)*.003),ra=radius(p);
    p.x=clamp(p.x+(p.dash>0?p.dx:x)*speed*TICK,ra,W-ra);p.y=clamp(p.y+(p.dash>0?p.dy:y)*speed*TICK,ra,H-ra);
    for(let i=0;i<r.orbs.length;i++){let o=r.orbs[i];if(distance(p,o)<ra+(o.value===3?9:5)){p.aura=Math.min(220,p.aura+o.value);p.score+=o.value*10;r.orbs[i]=makeOrb(rng)}}
   }
   const [a,b]=r.players;let d=distance(a,b),need=(radius(a)+radius(b))*.86;
   if(d<need){
    if(a.dash<=0&&b.dash<=0){const nx=d>1e-6?(a.x-b.x)/d:1,ny=d>1e-6?(a.y-b.y)/d:0,push=(need-d)/2;for(const [p,k] of [[a,1],[b,-1]]){const ra=radius(p);p.x=clamp(p.x+nx*push*k,ra,W-ra);p.y=clamp(p.y+ny*push*k,ra,H-ra)}}
    if(a.shield<=0&&b.shield<=0){const big=a.aura>b.aura?a:b,small=big===a?b:a,loss=Math.min(7,Math.max(0,small.aura-5));if(big.aura>=small.aura+4&&loss){small.aura-=loss;big.aura=Math.min(220,big.aura+Math.floor(loss/2));small.shield=1.2;big.shield=.3}}
   }
  }
  if(now-r.started>=DURATION*1000){r.phase='finished';r.endedAt=now}
 }
 function publicState(r,idx,now){
  return {phase:r.phase,me:idx,time:r.started==null?DURATION:Math.max(0,DURATION-(Math.min(now,r.endedAt||now)-r.started)/1000),
   players:r.players.map(({x,y,aura,score,cooldown,dash,shield})=>({x:Math.round(x*10)/10,y:Math.round(y*10)/10,aura,score,cooldown:Math.round(cooldown*10)/10,dash:dash>0,shield:shield>0})),orbs:r.orbs.map(({x,y,value})=>({x:Math.round(x),y:Math.round(y),value}))};
 }
 function handle(body,auth){
  const now=clock();clean(now);
  if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.action!=='string')return err(400,'invalid request');
  if(body.action==='create'){
   if(!validObject(body,['action']))return err(400,'invalid request');
   // Global allocation ceiling + burst limit to bound resource use; wait for TTL recovery.
   if(rooms.size>=capacity)return err(503,'Invitation capacity reached; retry later.');
   if(now-lastCreated>10000){lastCreated=now;createCount=0}
   if(++createCount>4)return err(429,'Room creation temporarily limited.');
   const id=code(),t=token(),r={created:now,started:null,lastTick:now,carry:0,phase:'waiting',players:[makeSeat(220,H/2,t,now)],orbs:Array.from({length:44},()=>makeOrb(rng))};
   rooms.set(id,r);return response(200,{room:id,token:t,state:publicState(r,0,now)})
  }
  if(!validCode(body.room))return err(400,'invalid room code');
  const r=rooms.get(body.room);
  if(body.action==='join'){
   if(!validObject(body,['action','room']))return err(400,'invalid request');
   if(!r||r.phase!=='waiting'||r.players.length!==1)return err(404,'Invitation unavailable.');
   const t=token();r.players.push(makeSeat(W-220,H/2,t,now));r.phase='playing';r.started=r.lastTick=now;r.players[0].seen=now;
   return response(200,{room:body.room,token:t,state:publicState(r,1,now)})
  }
  if(!validToken(auth)||!r)return err(404,'Room unavailable.');
  const d=digest(auth),idx=r.players.findIndex(p=>timingSafeEqual(p.auth,d));
  if(idx<0)return err(404,'Room unavailable.');
  const p=r.players[idx];
  if(body.action==='leave'){
   if(!validObject(body,['action','room']))return err(400,'invalid request');
   r.phase='disconnected';r.endedAt=now;return response(200,{state:publicState(r,idx,now)})
  }
  if(body.action!=='poll'||!validObject(body,['action','room','seq','x','y','dodge'])||!Number.isSafeInteger(body.seq)||body.seq<0||body.seq>1e8||!Number.isFinite(body.x)||Math.abs(body.x)>1||!Number.isFinite(body.y)||Math.abs(body.y)>1||typeof body.dodge!=='boolean')return err(400,'invalid input');
  if(p.lastRequest&&now-p.lastRequest<125)return err(429,'Polling too fast.');
  if(body.seq<=p.lastSeq)return err(409,'Stale input sequence.');
  // Advance prior input first; apply input prospectively and never trust coordinates, score or clock from client.
  advance(r,now);
  p.lastRequest=now;p.lastSeq=body.seq;p.seen=now;
  const [x,y]=norm(body.x,body.y);p.input={x,y,dodge:body.dodge||p.input.dodge};
  return response(200,{state:publicState(r,idx,now)})
 }
 return {handle,roomCount:()=>rooms.size};
}

