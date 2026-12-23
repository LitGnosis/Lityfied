// Staged adult owner-invite beta only. Do not deploy or enable on an account
// without independently verified provider-level $0 hard spending protection.
export const MODEL='@cf/black-forest-labs/flux-1-schnell';
export const KIND='flux-image-v1';
const ORIGIN='https://lityfied.com';
export const PATH='/api/studio/invite-image';
const HEADERS={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const result=(status,code)=>Response.json({status:code},{status,headers:HEADERS});
const encoder=new TextEncoder();
const cleanToken=t=>typeof t==='string'&&/^[A-Za-z0-9_-]{43,128}$/.test(t);
export async function inviteDigest(token,secret){
 if(!cleanToken(token)||typeof secret!=='string'||secret.length<32||secret.length>256)throw Error('invalid_invite');
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode('lityfied-flux-invite-v1:'+token)));
 return Array.from(sig,b=>b.toString(16).padStart(2,'0')).join('');
}
// This is a conservative project-purpose filter, not full safety moderation.
// Owner-issued invite and provider safety controls must be independently reviewed.
export function approvedPrompt(obj){
 if(!obj||Array.isArray(obj)||typeof obj!=='object'||obj.adultRepresentative!==true||obj.rightsConfirmed!==true||Object.keys(obj).some(k=>!['adultRepresentative','rightsConfirmed','prompt'].includes(k))||typeof obj.prompt!=='string')return null;
 const p=obj.prompt.trim().normalize('NFKC');
 if(p.length<15||p.length>600||/[\u0000-\u001f\u007f]/u.test(p)||/(?:https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.\w+|\d{9,}|\b(?:password|api[ -]?key|private address|personal data)\b)/i.test(p))return null;
 if(/\b(?:child|children|minor|underage|teen|schoolgirl|schoolboy|baby|toddler|naked|nude|porn\w*|sexual\w*|erotic\w*|rape|gore|dismember\w*|suicide|self.harm|deepfake|celebrity|real.person|impersonat\w*|copyrighted character|stolen|fake id)\b/i.test(p))return null;
 return p;
}
async function readPrompt(req){
 if(req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json'||Number(req.headers.get('content-length')||0)>4096||!req.body)return null;
 const reader=req.body.getReader(),chunks=[];let bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>4096){await reader.cancel();return null;}chunks.push(value);}const all=new Uint8Array(bytes);let off=0;for(const x of chunks){all.set(x,off);off+=x.length;}return approvedPrompt(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all)));}catch{return null;}finally{reader.releaseLock();}
}
// Reserve once, before inference. Single atomic SQL write with both cap and
// invite predicates, no read-then-write race. Failed inference retains quota.
export const RESERVE_SQL=`INSERT OR IGNORE INTO ai_quota_log(day,bucket,kind,created_at)
SELECT ?, ?, ?, ?
WHERE EXISTS(SELECT 1 FROM ai_quota_config WHERE id=? AND enabled=1 AND length(salt)>=16)
AND EXISTS(SELECT 1 FROM ai_flux_invites WHERE digest=? AND enabled=1 AND expires_at>?)
AND (SELECT COUNT(*) FROM ai_quota_log WHERE day=? AND kind=?)<8`;
export function createHandler(clock=()=>Date.now()){
 return async function fetch(req,env){
  const url=new URL(req.url);
  // Route must be exact apex same-origin. Do not use a public workers.dev alias.
  if(url.origin!==ORIGIN||url.pathname!==PATH||url.search)return result(404,'unavailable');
  if(req.method!=='POST')return result(405,'unavailable');
  if(req.headers.get('origin')!==ORIGIN||req.headers.get('sec-fetch-site')!=='same-origin')return result(403,'origin_denied');
  if(env?.FLUX_INVITE_ENABLED!=='true'||env?.FLUX_FREE_PROVIDER_HARD_STOP_VERIFIED!=='true'||!env?.DB||!env?.AI||typeof env?.INVITE_HASH_SECRET!=='string'||env.INVITE_HASH_SECRET.length<32)return result(503,'disabled');
  const rawToken=/^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(req.headers.get('authorization')||'')?.[1];
  if(!rawToken)return result(401,'invite_required');
  const prompt=await readPrompt(req);if(!prompt)return result(400,'invalid_prompt');
  try{
   const digest=await inviteDigest(rawToken,env.INVITE_HASH_SECRET),ms=clock(),day=new Date(ms).toISOString().slice(0,10),sec=Math.floor(ms/1000);
   const reservation=await env.DB.prepare(RESERVE_SQL).bind(day,digest,KIND,sec,1,digest,sec,day,KIND).run();
   // No inference on uncertain write, quota exhaustion, revoked or expired invite.
   if(reservation?.success!==true||reservation.meta?.changes!==1)return result(429,'invite_or_quota_unavailable');
   const response=await env.AI.run(MODEL,{prompt,steps:4});
   if(typeof response?.image!=='string'||response.image.length>12000000||!/^[-A-Za-z0-9+/]+={0,2}$/.test(response.image))return result(502,'provider_unavailable');
   const bytes=Uint8Array.from(atob(response.image),c=>c.charCodeAt(0));
   if(bytes.length<4||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return result(502,'provider_unavailable');
   return new Response(bytes,{headers:{...HEADERS,'Content-Type':'image/jpeg','Content-Disposition':'attachment; filename="lityfied-private-draft.jpg"'}});
  }catch{return result(503,'unavailable');}
 };
}
export default {fetch:createHandler()};
