import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {generateKeyPairSync,sign,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {createReviewIdentityBoundary} from '../../lib/lityfied-deal-auth-review.mjs';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
const source=process.env.LITYFIED_SOURCE_ROOT||new URL('../..',import.meta.url).pathname;
const db=new PGlite();
for(const f of ['lityfied-inquiries-review.sql','lityfied-deal-workflow-staged.sql'])await db.exec(await fs.readFile(source+'/ops/'+f,'utf8'));
await db.exec(`CREATE ROLE qa_owner LOGIN; CREATE ROLE qa_client_a LOGIN; CREATE ROLE qa_client_b LOGIN;
INSERT INTO lityfied_deals.principals VALUES ('qa_owner','owner'),('qa_client_a','client'),('qa_client_b','client');
GRANT USAGE ON SCHEMA lityfied_deals TO qa_owner,qa_client_a,qa_client_b;
GRANT EXECUTE ON FUNCTION lityfied_deals.open_deal(text,name) TO qa_owner;
GRANT EXECUTE ON FUNCTION lityfied_deals.read_deal(uuid),lityfied_deals.advance(uuid,text,text) TO qa_owner,qa_client_a,qa_client_b;`);
const issuer='https://accounts.fixture.invalid/neondb/auth', audience='lityfied-fixture';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');const rogue=generateKeyPairSync('ed25519');const jwks=new Map([['fixture-key',publicKey.export({format:'jwk'})]]);
const users=new Map();const sessions=new Map();const members=new Map([['subject-owner',{kind:'owner',dbRole:'qa_owner'}],['subject-a',{kind:'client',dbRole:'qa_client_a'}],['subject-b',{kind:'client',dbRole:'qa_client_b'}]]);
const auth=createReviewIdentityBoundary({issuer,audience,publicKeys:jwks,resolvePrincipal:async({subject})=>members.get(subject),isSessionActive:async({subject,sessionId})=>sessions.get(sessionId)===subject});
function mint(subject,sid,opts={},header={},key=privateKey){const now=Math.floor(Date.now()/1000),enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const signed=enc({alg:'EdDSA',kid:'fixture-key',...header})+'.'+enc({iss:issuer,aud:audience,sub:subject,sid,emailVerified:true,iat:now,exp:now+899,...opts});return signed+'.'+sign(null,Buffer.from(signed),key).toString('base64url');}
// Purely synthetic local fixture: no email delivery, persistent identity,
// network access, customer or production password. Process-local scrypt hashes.
const ownerSecrets=new Map();
for(const [email,sub] of [['owner@example.test','subject-owner'],['a@example.test','subject-a'],['b@example.test','subject-b'],['outsider@example.test','subject-unmapped']]){
 const secret=randomBytes(24).toString('hex');const salt=randomBytes(16);users.set(email,{sub,salt,hash:scryptSync(secret,salt,32)});ownerSecrets.set(email,secret);
}
const roles=new Set(['qa_owner','qa_client_a','qa_client_b']);let queue=Promise.resolve();
function asRole(role,fn){if(!roles.has(role))throw Error('unconfigured role');const item=queue.then(async()=>{await db.exec('SET SESSION AUTHORIZATION '+role);try{return await fn()}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;')}});queue=item.catch(()=>{});return item;}
const respond=(res,status,payload)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(payload));};
const statuses={advanced:200,not_found:404,conflict:409,transition_denied:403};
const server=http.createServer(async(req,res)=>{
 try{
 const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>4096)return respond(res,413,{});chunks.push(c);}const body=chunks.length?JSON.parse(Buffer.concat(chunks)):{};
 if(req.method==='POST'&&req.url==='/fixture/sign-in'){
  const u=users.get(body.email);if(!u||typeof body.secret!=='string'||body.secret.length>128||!timingSafeEqual(u.hash,scryptSync(body.secret,u.salt,32)))return respond(res,401,{});
  const sid=randomBytes(24).toString('hex');sessions.set(sid,u.sub);return respond(res,200,{token:mint(u.sub,sid)});
 }
 const identity=await auth(req.headers.authorization);if(!identity)return respond(res,401,{});
 if(req.method==='POST'&&req.url==='/fixture/sign-out'){
  const sid=JSON.parse(Buffer.from(req.headers.authorization.split('.')[1],'base64url')).sid;sessions.delete(sid);return respond(res,204,{});
 }
 if(req.method==='POST'&&req.url==='/fixture/deal'){
  if(identity.kind!=='owner')return respond(res,403,{});
  // Resolve immutable client subject on the backend. Arbitrary DB role or
  // email in request cannot confer membership.
  const mapped=members.get(body.clientSubject);if(mapped?.kind!=='client')return respond(res,403,{});
  const a=await asRole(identity.dbRole,()=>db.query('SELECT lityfied_deals.open_deal($1,$2::name) AS id',[body.ref,mapped.dbRole]));return respond(res,201,a.rows[0]);
 }
 const deal=/^\/fixture\/deal\/([0-9a-f-]{36})$/.exec(req.url)?.[1];if(!deal)return respond(res,404,{});
 if(req.method==='GET'){const r=await asRole(identity.dbRole,()=>db.query('SELECT * FROM lityfied_deals.read_deal($1::uuid)',[deal]));return respond(res,r.rows.length?200:404,r.rows[0]||{});}
 if(req.method==='POST'){const r=await asRole(identity.dbRole,()=>db.query('SELECT lityfied_deals.advance($1::uuid,$2,$3) AS status',[deal,body.expected,body.target]));return respond(res,statuses[r.rows[0].status],r.rows[0]);}
 return respond(res,405,{});
 }catch(e){return respond(res,e.code==='42501'?403:400,{});}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
let count=0;async function call(method,path,status,token,body){const r=await fetch(base+path,{method,headers:{...(token?{authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});assert.equal(r.status,status,`${method} ${path} returned ${r.status} not ${status}`);count++;return status===204?{}:await r.json();}
async function login(email){return (await call('POST','/fixture/sign-in',200,null,{email,secret:ownerSecrets.get(email)})).token;}
try{
 const ra='a'.repeat(64),rb='b'.repeat(64);await db.query("SELECT lityfied_intake.submit($1,'licensing',$2,'Synthetic A','US','Synthetic project details only')",[ra,'a@example.test']);await db.query("SELECT lityfied_intake.submit($1,'licensing',$2,'Synthetic B','US','Synthetic project details only')",[rb,'b@example.test']);
 await call('POST','/fixture/sign-in',401,null,{email:'a@example.test',secret:'wrong'});
 const owner=await login('owner@example.test'),a=await login('a@example.test'),b=await login('b@example.test'),outsider=await login('outsider@example.test');
 const dealA=(await call('POST','/fixture/deal',201,owner,{ref:ra,clientSubject:'subject-a'})).id;
 const dealB=(await call('POST','/fixture/deal',201,owner,{ref:rb,clientSubject:'subject-b'})).id;
 const path='/fixture/deal/'+dealA;
 assert.deepEqual(Object.keys(await call('GET',path,200,a)).sort(),['id','state','updated_at']);
 await call('GET',path,404,b);await call('GET','/fixture/deal/'+dealB,404,a);await call('GET',path,401,outsider);await call('GET',path,401,null);
 const sid=JSON.parse(Buffer.from(a.split('.')[1],'base64url')).sid;
 for(const token of [mint('subject-a',sid,{iss:'https://other.invalid'}),mint('subject-a',sid,{aud:'other'}),mint('subject-a',sid,{emailVerified:false}),mint('subject-a',sid,{exp:Math.floor(Date.now()/1000)-1}),mint('subject-a',sid,{exp:Math.floor(Date.now()/1000)+1200}),mint('subject-a',sid,{}, {alg:'HS256'}),mint('subject-a',sid,{}, {kid:'wrong'}),mint('subject-a',sid,{}, {},rogue.privateKey),mint('subject-owner',sid)])await call('GET',path,401,token);
 await call('POST','/fixture/deal',403,mint('subject-a',sid,{role:'owner'}),{ref:ra,clientSubject:'subject-b'});
 await call('POST',path,403,a,{expected:'inquiry_received',target:'proposal_ready'});
 await call('POST',path,200,owner,{expected:'inquiry_received',target:'proposal_ready'});
 await call('POST',path,409,owner,{expected:'inquiry_received',target:'proposal_ready'});
 await call('POST',path,200,a,{expected:'proposal_ready',target:'proposal_approved'});
 await call('POST',path,200,owner,{expected:'proposal_approved',target:'in_production'});
 await call('POST',path,200,owner,{expected:'in_production',target:'delivery_ready'});
 await call('POST',path,200,a,{expected:'delivery_ready',target:'delivery_accepted'});
 await call('POST','/fixture/sign-out',204,a);await call('GET',path,401,a);
 const a2=await login('a@example.test');assert.equal((await call('GET',path,200,a2)).state,'delivery_accepted');
 await assert.rejects(asRole('qa_client_a',()=>db.query('SELECT * FROM lityfied_deals.deals')),/permission denied/);
 await db.query("UPDATE lityfied_intake.inquiries SET received_at=now()-interval '31 days' WHERE fingerprint=$1",[ra]);await call('GET',path,404,a2);
 assert.equal((await db.query('SELECT lityfied_intake.purge_expired() AS n')).rows[0].n,1);
 assert.equal((await db.query('SELECT count(*) AS n FROM lityfied_deals.history WHERE deal_id=$1',[dealA])).rows[0].n,0);
 console.log(`PASS ${count} real loopback HTTP assertions: synthetic scrypt sign-in; signed Ed25519 JWT; issuer/audience/key/expiry/email/session checks; no auth/unknown subject; ownership; no caller role; workflow/audit/expiry/purge; logout invalidation, fresh login. No production provider involved.`);
}finally{await new Promise(resolve=>server.close(resolve));await db.close();}
