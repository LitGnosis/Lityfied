import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {createAdultAccountService,adultInviteDigest,adultOwnerMfaEnvelope,adultTotpCode,adultUnavailable} from '../lib/lityfied-adult-account.mjs';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
const db=new PGlite();await db.exec(await fs.readFile(new URL('../ops/lityfied-adult-accounts.sql',import.meta.url),'utf8'));
await db.exec(`CREATE ROLE adult_app LOGIN;CREATE ROLE unrelated_app LOGIN;
GRANT USAGE ON SCHEMA lityfied_adult TO adult_app;
GRANT EXECUTE ON FUNCTION lityfied_adult.ready(),lityfied_adult.begin_activation(text,text,text),lityfied_adult.claim_invite(text,text,text,text),lityfied_adult.begin_login(text,text,text),lityfied_adult.finish_login(text,text,text,bigint),lityfied_adult.identity(text),lityfied_adult.revoke(text),lityfied_adult.list_deals(text),lityfied_adult.read_deal(text,uuid),lityfied_adult.list_clients(text),lityfied_adult.open_deal(text,uuid,text),lityfied_adult.advance(text,uuid,text,text) TO adult_app;`);
let queue=Promise.resolve();
function inRole(role,job){const p=queue.then(async()=>{await db.exec('SET SESSION AUTHORIZATION '+role);try{return await job();}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;');}});queue=p.catch(()=>{});return p;}
const pepper=randomBytes(48).toString('base64url'),mfa=randomBytes(20);
let ownerCode;
const fixtures={};for(const [name,role] of [['a','client'],['b','client'],['owner','owner'],['player','player']]){
 const invite=randomBytes(32).toString('base64url'),email=name+'@example.test',password='Fixture-password-'+name+'-only';
 await db.query("INSERT INTO lityfied_adult.invites(digest,email,role,mfa_envelope,expires_at) VALUES($1,$2,$3,$4,now()+interval '1 day')",[adultInviteDigest(invite),email,role,role==='owner'?adultOwnerMfaEnvelope(mfa,pepper):null]);
 fixtures[name]={email,invite,password};
}
const origin='https://lityfied.com',svc=createAdultAccountService({origin,pepper,query:async(sql,args)=>inRole('adult_app',async()=>(await db.query(sql,args)).rows)});
const server=http.createServer(async(req,res)=>{
 const pieces=[];for await(const c of req)pieces.push(c);
 const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join('; '):v);
 const action=req.url.split('?')[0].split('/').at(-1);
 const r=new Request(origin+req.url,{method:req.method,headers,...(pieces.length?{body:Buffer.concat(pieces)}:{})});
 const response=await svc.handle(r,action);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port,session={};let checks=0;
async function call(name,action,expected,body,overrides={}){
 const headers={Origin:origin,'Sec-Fetch-Site':'same-origin',...(session[name]?{Cookie:session[name]}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...overrides};
 const r=await fetch(base+'/adult/api/account/'+action,{method:body===undefined?'GET':'POST',headers,...(body!==undefined?{body:JSON.stringify(body)}:{})});const data=await r.json();assert.equal(r.status,expected,JSON.stringify({name,action,actual:r.status,data}));
 assert.equal(r.headers.get('cache-control'),'no-store');checks++;
 const cookie=r.headers.get('set-cookie');if(cookie){assert.match(cookie,/; Path=\/adult; Secure; HttpOnly; SameSite=Strict;/);assert.doesNotMatch(cookie,/; Domain=/i);session[name]=cookie.split(';')[0];}
 return data;
}
try{
 await call('none','me',401);await call('none','status',200);
 await call('none','activate',403,{...fixtures.a,adult:true},{Origin:'https://evil.example'});
 await call('none','activate',400,{...fixtures.a,adult:false});
 await call('none','activate',400,{...fixtures.a,invite:randomBytes(32).toString('base64url'),adult:true});
 for(const name of Object.keys(fixtures)){
  await call(name,'activate',200,{...fixtures[name],adult:true,role:'owner'});
  await call(name,'activate',400,{...fixtures[name],adult:true}); // one-use
  if(name==='owner'){ownerCode=adultTotpCode(mfa);await call(name,'login',401,{email:fixtures[name].email,password:fixtures[name].password});}
  await call(name,'login',200,{email:fixtures[name].email,password:fixtures[name].password,role:'owner',...(name==='owner'?{otp:ownerCode}:{})});
 }
 const a=await call('a','me',200),b=await call('b','me',200),owner=await call('owner','me',200),player=await call('player','me',200);
 assert.equal(a.role,'client');assert.equal(b.role,'client');assert.equal(owner.role,'owner');assert.equal(player.role,'player');assert.notEqual(a.accountId,b.accountId);
 assert.deepEqual(Object.keys(a).sort(),['accountId','role']);
 await call('a','clients',403);const list=await call('owner','clients',200);assert.equal(list.clients.length,2);
 await call('player','deals',200);await call('a','open-deal',403,{client:b.accountId,title:'forged'});
 const da=(await call('owner','open-deal',201,{client:a.accountId,title:'Private project A'})).id;
 const dbb=(await call('owner','open-deal',201,{client:b.accountId,title:'Private project B'})).id;
 assert.equal((await call('a','deals',200)).deals.length,1);assert.equal((await call('b','deals',200)).deals[0].id,dbb);
 assert.equal((await call('player','deals',200)).deals.length,0);
 await call('b','deal?id='+da,404);await call('a','deal?id='+dbb,404);await call('player','deal?id='+da,404);
 await call('b','advance',404,{id:da,expected:'inquiry_received',target:'proposal_ready'});
 await call('a','advance',403,{id:da,expected:'inquiry_received',target:'proposal_ready'});
 await call('owner','advance',200,{id:da,expected:'inquiry_received',target:'proposal_ready'});
 await call('owner','advance',409,{id:da,expected:'inquiry_received',target:'proposal_ready'});
 await call('owner','advance',403,{id:da,expected:'proposal_ready',target:'proposal_approved'});
 await call('a','advance',200,{id:da,expected:'proposal_ready',target:'proposal_approved'});
 await call('owner','advance',200,{id:da,expected:'proposal_approved',target:'in_production'});
 await call('owner','advance',200,{id:da,expected:'in_production',target:'delivery_ready'});
 await call('a','advance',200,{id:da,expected:'delivery_ready',target:'delivery_accepted'});
 await call('owner','deal?id='+da,200);assert.equal((await call('a','deal?id='+da,200)).state,'delivery_accepted');
 await call('a','advance',403,{id:da,expected:'delivery_accepted',target:'proposal_ready'});
 const old=session.a;await call('a','logout',200,{});await call('a','me',401,undefined,{Cookie:old});
 await call('a','login',200,{email:fixtures.a.email,password:fixtures.a.password});
 await db.query("UPDATE lityfied_adult.sessions SET last_seen=now()-interval '31 minutes' WHERE account_id=$1",[a.accountId]);await call('a','me',401);
 await db.query("UPDATE lityfied_adult.accounts SET disabled_at=now() WHERE id=$1",[b.accountId]);await call('b','me',401);
 await call('b','login',401,{email:fixtures.b.email,password:fixtures.b.password});
 for(let i=0;i<5;i++)await call('unknown','login',401,{email:'unknown@example.test',password:'bad-password'});
 await call('unknown','login',429,{email:'unknown@example.test',password:'bad-password'});
 const ownerCookie=session.owner;await call('owner','logout',200,{});await call('owner','me',401,undefined,{Cookie:ownerCookie});await call('owner','login',401,{email:fixtures.owner.email,password:fixtures.owner.password,otp:ownerCode});
 await assert.rejects(inRole('adult_app',()=>db.query('SELECT verifier FROM lityfied_adult.accounts')),/permission denied/);
 await assert.rejects(inRole('adult_app',()=>db.query("SELECT lityfied_adult.allow_bucket('x',1,1)")),/permission denied/);
 await assert.rejects(inRole('unrelated_app',()=>db.query("SELECT * FROM lityfied_adult.identity('x')")),/permission denied/);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM lityfied_adult.events WHERE deal_id=$1',[da])).rows[0].n,6);
 assert.equal(adultUnavailable().status,503);
 console.log('PASS',checks,'actual loopback HTTP assertions; local PGlite SQL, true password KDF, one-use invites, cookies, two-client IDOR isolation, owner/client roles, revocation/expiry, limits and permission denial');
}catch(e){console.error(e);process.exitCode=1;}finally{server.close();await db.close();}
