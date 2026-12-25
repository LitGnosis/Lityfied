import { randomBytes, createHmac, createHash, createCipheriv, createDecipheriv, timingSafeEqual, scrypt as callbackScrypt } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt=promisify(callbackScrypt);
const COOKIE='__Secure-lityfied_adult',TOKEN=/^[A-Za-z0-9_-]{43}$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const roles=new Set(['player','client','owner']);
const states=new Set(['inquiry_received','proposal_ready','proposal_approved','in_production','delivery_ready','delivery_accepted']);
export const ADULT_COOKIE=COOKIE;
export const adultInviteDigest=code=>createHash('sha256').update('Lityfied adult invitation v1\0'+code).digest('hex');
const mfaKey=pepper=>createHmac('sha256',pepper).update('Lityfied adult owner MFA key v1').digest();
export function adultOwnerMfaEnvelope(secret,pepper){
 if(!Buffer.isBuffer(secret)||secret.length!==20)throw Error('Use 160-bit TOTP secret');const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',mfaKey(pepper),iv);cipher.setAAD(Buffer.from('lityfied-owner-mfa-v1'));
 return Buffer.concat([iv,cipher.update(secret),cipher.final(),cipher.getAuthTag()]).toString('base64url');
}
export function adultTotpCode(secret,step=Math.floor(Date.now()/30000)){
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(step));const h=createHmac('sha1',secret).update(counter).digest(),offset=h.at(-1)&15;
 return String((h.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');
}
function ownerMfaStep(envelope,code,pepper){
 try{if(typeof envelope!=='string'||!/^[-_A-Za-z0-9]{64}$/.test(envelope)||typeof code!=='string'||!/^\d{6}$/.test(code))return null;
 const b=Buffer.from(envelope,'base64url'),decipher=createDecipheriv('aes-256-gcm',mfaKey(pepper),b.subarray(0,12));decipher.setAAD(Buffer.from('lityfied-owner-mfa-v1'));decipher.setAuthTag(b.subarray(32));const secret=Buffer.concat([decipher.update(b.subarray(12,32)),decipher.final()]);
 const step=Math.floor(Date.now()/30000);for(const offset of [0,-1,1])if(timingSafeEqual(Buffer.from(adultTotpCode(secret,step+offset)),Buffer.from(code)))return step+offset;
 return null;}catch{return null;}
}

export function createAdultAccountService({query,pepper,origin='https://lityfied.com',studioDraftUiAdvertised=()=>false}){
 if(typeof query!=='function'||typeof pepper!=='string'||Buffer.byteLength(pepper)<32)throw Error('unconfigured');
 const hmac=(kind,value)=>createHmac('sha256',pepper).update(kind+'\0'+value).digest('hex');
 const digest=t=>hmac('adult-session-v1',t);
 const random=()=>randomBytes(32).toString('base64url');
 const rows=async(sql,args=[])=>await query(sql,args);
 const first=async(sql,args=[])=>((await rows(sql,args))[0]||{});
 const email=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())?v.trim().toLowerCase():null;
 const password=(v,activation=false)=>typeof v==='string'&&Buffer.byteLength(v)<=256&&Buffer.byteLength(v)>=(activation?12:1);
 let busy=0;
 async function proof(pw,salt){
   if(busy>=2)throw Error('busy');busy++;
   try{const v=await scrypt(pw,Buffer.from(salt,'hex'),32,{N:32768,r:8,p:3,maxmem:64*1024*1024});return hmac('adult-password-v1',v.toString('hex'));}
   finally{busy--;}
 }
 function getToken(req){
  const hits=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
  if(hits.length!==1)return null;const token=hits[0].slice(COOKIE.length+1);return TOKEN.test(token)?token:null;
 }
 function resp(status,body,cookie){
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
  if(cookie!==undefined)headers['Set-Cookie']=COOKIE+'='+cookie+'; Path=/adult; Secure; HttpOnly; SameSite=Strict; Max-Age='+(cookie?28800:0);
  return Response.json(body,{status,headers});
 }
 async function identity(req){
  const token=getToken(req);if(!token)return null;
  try{const row=await first('SELECT * FROM lityfied_adult.identity($1)',[digest(token)]);return roles.has(row.role)&&UUID.test(row.account_id||'')?{accountId:row.account_id,role:row.role}:null;}catch{return null;}
 }
 async function body(req){
  if(req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')return null;
  if(Number(req.headers.get('content-length')||0)>4096)return null;
  const reader=req.body?.getReader();if(!reader)return null;
  let size=0,all=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return null;}all.push(Buffer.from(value));}const parsed=JSON.parse(Buffer.concat(all).toString('utf8'));return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:null;}catch{return null;}
 }
 const sameOrigin=req=>req.headers.get('origin')===origin&&req.headers.get('sec-fetch-site')==='same-origin';
 async function handle(req,action){
  try{
   if(req.method==='GET'&&action==='status'){const x=await first('SELECT lityfied_adult.ready() AS ready');return x.ready===true?resp(200,{enabled:true}):resp(503,{enabled:false,status:'unavailable'});}
   if(req.method==='GET'&&action==='me'){const principal=await identity(req);return principal?resp(200,studioDraftUiAdvertised()===true?{...principal,studioDraftsAvailable:true}:principal):resp(401,{status:'unauthorized'});}
   if(req.method==='POST'&&!sameOrigin(req))return resp(403,{status:'origin_not_allowed'});
   if(req.method==='POST'&&action==='activate'){
    const b=await body(req),mail=email(b?.email);if(!mail||b?.adult!==true||!password(b?.password,true)||!TOKEN.test(b?.invite||''))return resp(400,{status:'invalid_activation'});
    const inv=adultInviteDigest(b.invite),attempt=hmac('activation-key',mail);
    const allowed=await first('SELECT lityfied_adult.begin_activation($1,$2,$3) AS allowed',[attempt,inv,mail]);
    if(!allowed.allowed)return resp(400,{status:'invalid_or_expired_invitation'});
    const salt=randomBytes(16).toString('hex'),verifier=await proof(b.password,salt);
    const done=await first('SELECT lityfied_adult.claim_invite($1,$2,$3,$4) AS ok',[inv,mail,salt,verifier]);
    return done.ok?resp(200,{status:'activated_sign_in'}):resp(400,{status:'invalid_or_expired_invitation'});
   }
   if(req.method==='POST'&&action==='login'){
    const b=await body(req),mail=email(b?.email);if(!mail||!password(b?.password))return resp(400,{status:'invalid_credentials'});
    const challenge=hmac('login-challenge',random()),attempt=hmac('login-key',mail);
    const start=await first('SELECT * FROM lityfied_adult.begin_login($1,$2,$3)',[mail,attempt,challenge]);
    if(!start.allowed)return resp(429,{status:'try_later'});
    const salt=typeof start.salt==='string'&&/^[0-9a-f]{32}$/.test(start.salt)?start.salt:randomBytes(16).toString('hex');
    const verifier=await proof(b.password,salt),token=random();
    const mfaStep=typeof start.mfa_envelope==='string'?ownerMfaStep(start.mfa_envelope,b?.otp,pepper):null;
    const finish=await first('SELECT lityfied_adult.finish_login($1,$2,$3,$4::bigint) AS ok',[challenge,verifier,digest(token),mfaStep]);
    return finish.ok?resp(200,{status:'signed_in'},token):resp(401,{status:'invalid_credentials'});
   }
   const token=getToken(req);if(!token)return resp(401,{status:'unauthorized'});
   if(req.method==='POST'&&action==='logout'){await first('SELECT lityfied_adult.revoke($1)',[digest(token)]);return resp(200,{status:'signed_out'},'');}
   const principal=await identity(req);if(!principal)return resp(401,{status:'unauthorized'});
   const session=digest(token);
   if(req.method==='GET'&&action==='deals')return resp(200,{deals:await rows('SELECT * FROM lityfied_adult.list_deals($1)',[session])});
   if(req.method==='GET'&&action==='deal'){
    const id=new URL(req.url).searchParams.get('id');if(!UUID.test(id||''))return resp(404,{status:'not_found'});
    const item=await first('SELECT * FROM lityfied_adult.read_deal($1,$2::uuid)',[session,id]);return item.id?resp(200,item):resp(404,{status:'not_found'});
   }
   if(req.method==='GET'&&action==='clients'){
    if(principal.role!=='owner')return resp(403,{status:'forbidden'});
    return resp(200,{clients:await rows('SELECT * FROM lityfied_adult.list_clients($1)',[session])});
   }
   if(req.method==='POST'&&action==='open-deal'){
    if(principal.role!=='owner')return resp(403,{status:'forbidden'});
    const b=await body(req),title=typeof b?.title==='string'?b.title.trim():'';
    if(!UUID.test(b?.client||'')||!title||title.length>120||/[\u0000-\u001f\u007f]/.test(title))return resp(400,{status:'invalid_deal'});
    const x=await first('SELECT lityfied_adult.open_deal($1,$2::uuid,$3) AS id',[session,b.client,title]);
    return x.id?resp(201,{id:x.id}):resp(404,{status:'not_found'});
   }
   if(req.method==='POST'&&action==='advance'){
    const b=await body(req);if(!UUID.test(b?.id||'')||!states.has(b?.expected)||!states.has(b?.target))return resp(400,{status:'invalid_transition'});
    const x=await first('SELECT lityfied_adult.advance($1,$2::uuid,$3,$4) AS status',[session,b.id,b.expected,b.target]);
    return resp(({advanced:200,not_found:404,conflict:409,transition_denied:403})[x.status]||503,{status:x.status||'unavailable'});
   }
   return resp(404,{status:'not_found'});
  }catch{return resp(503,{status:'unavailable'});}
 }
 return {identity,handle};
}
export function adultUnavailable(){return Response.json({enabled:false,status:'unavailable'},{status:503,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});}
