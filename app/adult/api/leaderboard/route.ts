import {createScopedPgQuery,sameDatabaseDistinctRoles} from '@/lib/lityfied-pg';
import {randomInt} from 'node:crypto';
import {authorizeAdult} from '@/lib/lityfied-adult-auth';
import {requestShape,replay} from '@/lib/lityfied-leaderboard-replay.mjs';
export const runtime='nodejs';
const ORIGIN='https://lityfied.com',MAX=16384;
function reply(status:number,data:Record<string,unknown>){return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
function cfg(){const url=process.env.LITYFIED_LEADERBOARD_DATABASE_URL;const adult=process.env.LITYFIED_ADULT_DATABASE_URL;return process.env.ENABLE_LITYFIED_LEADERBOARDS==='true'&&url&&adult&&sameDatabaseDistinctRoles(adult,url)?url:null;}
const same=(req:Request)=>req.headers.get('sec-fetch-site')==='same-origin';
async function body(req:Request){if(!req.body)return null;const reader=req.body.getReader(),parts=[];let n=0;try{for(;;){const r=await reader.read();if(r.done)break;n+=r.value.length;if(n>MAX){await reader.cancel();return null;}parts.push(r.value);}const all=new Uint8Array(n);let off=0;for(const p of parts){all.set(p,off);off+=p.length;}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));}catch{return null;}finally{reader.releaseLock();}}
export async function GET(req:Request){
 const url=cfg();if(!url)return reply(503,{enabled:false,status:'leaderboard_unavailable'});
 if(!same(req))return reply(403,{status:'origin_not_allowed'});
 const adult=await authorizeAdult(req).catch(()=>null);if(!adult)return reply(401,{status:'adult_sign_in_required'});
 try{const sql=createScopedPgQuery(url);const rows=await sql('SELECT pseudonym,score,elapsed_ms FROM lityfied_leaderboards.board()');return reply(200,{enabled:true,entries:rows});}catch{return reply(503,{status:'leaderboard_unavailable'});}
}
export async function POST(req:Request){
 const url=cfg();if(!url)return reply(503,{enabled:false,status:'leaderboard_unavailable'});
 if(!same(req)||req.headers.get('origin')!==ORIGIN)return reply(403,{status:'origin_not_allowed'});
 if(req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')return reply(415,{status:'json_required'});
 if(Number(req.headers.get('content-length')??0)>MAX)return reply(413,{status:'request_too_large'});
 const adult=await authorizeAdult(req).catch(()=>null);if(!adult)return reply(401,{status:'adult_sign_in_required'});
 const raw=requestShape(await body(req));if(!raw)return reply(400,{status:'invalid_request'});
 try{
  const sql=createScopedPgQuery(url),id=adult.accountId;
  if(raw.action==='start'){const rows=await sql('SELECT challenge,seed FROM lityfied_leaderboards.issue($1::uuid,$2::integer)',[id,randomInt(3)]);if(!rows.length)return reply(429,{status:'challenge_rate_limited'});return reply(201,{challenge:rows[0].challenge,seed:rows[0].seed});}
  if(raw.action==='erase'){await sql('SELECT lityfied_leaderboards.erase($1::uuid)',[id]);return reply(200,{status:'erased'});}
  const item=await sql('SELECT seed,age_ms FROM lityfied_leaderboards.inspect($1::uuid,$2::uuid)',[id,raw.challenge]);
  if(!item.length)return reply(404,{status:'challenge_unavailable'});
  const proof=replay(Number(item[0].seed),raw.events,raw.finishMs,Number(item[0].age_ms));if(!proof)return reply(422,{status:'invalid_replay'});
  const accepted=await sql('SELECT lityfied_leaderboards.accept($1::uuid,$2::uuid,$3::integer,$4::integer) AS accepted',[id,raw.challenge,proof.score,proof.elapsedMs]);
  if(accepted[0]?.accepted!==true)return reply(409,{status:'challenge_unavailable'});
  return reply(200,{status:'accepted',score:proof.score,elapsedMs:proof.elapsedMs});
 }catch{return reply(503,{status:'leaderboard_unavailable'});}
}
