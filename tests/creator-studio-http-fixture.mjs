import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import http from 'node:http';
import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import {ADULT_COOKIE} from '../lib/lityfied-adult-account.mjs';
import {createStudioService,STUDIO_ROUTINES,studioUnavailable} from '../lib/lityfied-studio-http.mjs';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
test('adult studio loopback HTTP and actual private PostgreSQL functions: isolated accounts, consent, moderation and exact grants',async()=>{
 const db=new PGlite(),origin='https://lityfied.com',pepper=randomBytes(48).toString('base64url'),api='studio_http_app',other='studio_http_other';
 const q=(s,a=[])=>db.query(s,a);let queue=Promise.resolve(),checks=0,server,accountReady=true,now=60_000;
 function inRole(name,s,args=[]){const next=queue.then(async()=>{await db.exec('SET SESSION AUTHORIZATION '+name);try{return (await q(s,args)).rows;}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;')}});queue=next.catch(()=>{});return next;}
 const grant='GRANT USAGE ON SCHEMA lityfied_adult,lityfied_studio TO '+api+'; GRANT EXECUTE ON FUNCTION '+STUDIO_ROUTINES.join(',')+' TO '+api+';';
 const revoke='REVOKE EXECUTE ON FUNCTION lityfied_studio.list_drafts(text) FROM '+api;
 try{
  for(const f of ['lityfied-adult-accounts.sql','lityfied-studio-staged.sql'])await db.exec(await fs.readFile(new URL('../ops/'+f,import.meta.url),'utf8'));
  await db.exec('CREATE ROLE '+api+' LOGIN;CREATE ROLE '+other+' LOGIN;');
  const fixture={};
  for(const [name,role] of [['a','client'],['b','player'],['owner','owner'],['revoked','player'],['expired','client'],['disabled','client'],['idle','client']]){
   const id=randomUUID(),token=randomBytes(32).toString('base64url'),digest=createHmac('sha256',pepper).update('adult-session-v1\0'+token).digest('hex');fixture[name]={id,cookie:ADULT_COOKIE+'='+token,digest};
   await q('INSERT INTO lityfied_adult.accounts(id,email,role,salt,verifier,mfa_envelope,disabled_at) VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $7 THEN now() ELSE NULL END)',[id,name+'@example.test',role,'a'.repeat(32),'b'.repeat(64),role==='owner'?'A'.repeat(64):null,name==='disabled']);
   await q("INSERT INTO lityfied_adult.sessions(digest,account_id,expires_at,revoked_at,last_seen) VALUES($1,$2,now()+CASE WHEN $3 THEN interval '-1 minute' ELSE interval '1 hour' END,CASE WHEN $4 THEN now() ELSE NULL END,now()+CASE WHEN $5 THEN interval '-31 minutes' ELSE interval '0 minutes' END)",[digest,id,name==='expired',name==='revoked',name==='idle']);
  }
  const svc=createStudioService({reviewEnabled:true,query:(sql,args)=>inRole(api,sql,args),pepper,origin,accountReady:async()=>accountReady,clock:()=>now});
  server=http.createServer(async(req,res)=>{
   const chunks=[];for await(const c of req)chunks.push(c);const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join('; '):v);
   const r=new Request(origin+req.url,{method:req.method,headers,...(chunks.length?{body:Buffer.concat(chunks)}:{})});const response=await svc.handle(r,new URL(r.url).pathname.split('/').at(-1));
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
  });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port+'/adult/api/studio/';
  async function call(who,action,expected,body,overrides={},raw=false){
   const headers={Origin:origin,'Sec-Fetch-Site':'same-origin',...(fixture[who]?{Cookie:fixture[who].cookie}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...overrides};
   const r=await fetch(base+action,{method:body===undefined?'GET':'POST',headers,...(body===undefined?{}:{body:raw?body:JSON.stringify(body)})});const value=await r.json();checks++;assert.equal(r.status,expected,JSON.stringify({who,action,value}));assert.equal(r.headers.get('cache-control'),'no-store, private');assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('access-control-allow-origin'),null);return value;
  }
  assert.deepEqual(await call('none','status',503),{enabled:false,status:'unavailable'});
  await db.exec(grant);assert.deepEqual(await call('none','status',200),{enabled:true,status:'private_metadata_only'});
  accountReady=false;await call('none','status',503);await call('a','drafts',503);accountReady=true;
  await db.exec(revoke);await call('none','status',503);await db.exec(grant);
  await db.exec('GRANT SELECT ON lityfied_studio.drafts TO '+api);await call('none','status',503);await db.exec('REVOKE SELECT ON lityfied_studio.drafts FROM '+api);
  await db.exec('GRANT EXECUTE ON FUNCTION lityfied_adult.list_clients(text) TO '+api);await call('none','status',503);await db.exec('REVOKE EXECUTE ON FUNCTION lityfied_adult.list_clients(text) FROM '+api);
  await db.exec('GRANT '+other+' TO '+api);await call('none','status',503);await db.exec('REVOKE '+other+' FROM '+api);
  await call('none','drafts',401);await call('a','drafts',403,undefined,{'Sec-Fetch-Site':'same-site'});await call('a','drafts',403,undefined,{Origin:'https://evil.example'});await call('a','consent',403,{generation:0,enable:true},{Origin:'https://evil.example'});
  await call('a','drafts',401,undefined,{Cookie:fixture.a.cookie+'; '+fixture.b.cookie});await call('a','drafts',401,undefined,{Cookie:ADULT_COOKIE+'=fake'});
  for(const who of ['expired','revoked','disabled','idle'])await call(who,'drafts',401);
  await call('a','upload',404,{file:'forbidden'});await call('a','publish',404,{});await call('a','consent',415,{generation:0,enable:true},{'Content-Type':'text/plain'});await call('a','consent',400,'[1,2]',{},true);
  await call('a','consent',413,'x'.repeat(25000),{},true);await call('a','consent',400,{generation:0,enable:true,accountId:fixture.b.id});
  const template=randomUUID();await q("INSERT INTO lityfied_studio.templates(id,slug,title,summary,format,state,remix_permitted,rights_reference,reviewed_by,reviewed_at) VALUES($1,'approved-example','Fixture approved','Synthetic','animation','approved_metadata',true,'Fixture private rights only',$2,now())",[template,fixture.owner.id]);
  const templ=await call('a','templates',200);assert.equal(templ.templates.length,1);assert.deepEqual(Object.keys(templ.templates[0]).sort(),['format','id','remix_permitted','slug','summary','title']);
  const privateDraft={generation:0,draft:null,revision:0,request:randomUUID(),template,title:'Private QA scene',format:'animation',concept:'Synthetic concept'};
  await call('a','save-draft',403,privateDraft);assert.equal((await call('a','drafts',200)).enabled,false);
  for(const who of ['a','b'])await call(who,'consent',200,{generation:0,enable:true});
  await call('a','save-draft',400,{...privateDraft,concept:'bad\0value'});await call('a','save-draft',400,{...privateDraft,concept:'x'.repeat(2001)});
  const saved=await call('a','save-draft',200,privateDraft);assert.equal(saved.status,'saved');assert.equal((await call('a','save-draft',200,privateDraft)).status,'duplicate');await call('a','save-draft',409,{...privateDraft,concept:'different retry'});
  const draft=saved.id;assert.equal((await call('a','drafts',200)).drafts[0].id,draft);assert.deepEqual((await call('b','drafts',200)).drafts,[]);assert.deepEqual((await call('owner','drafts',200)).drafts,[]);
  await call('b','save-draft',404,{...privateDraft,draft,revision:1});
  const another=await call('b','save-draft',200,{...privateDraft,request:randomUUID(),title:'Private B'});assert.notEqual(another.id,draft);assert.equal((await call('b','drafts',200)).drafts[0].id,another.id);assert.equal((await call('a','drafts',200)).drafts.length,1);
  assert.deepEqual((await call('owner','submissions',200)).submissions,[]);
  const submission={generation:0,draft,revision:1,request:randomUUID(),rightsAttested:true,reviewConsent:true,rightsReference:'Synthetic rights reference',ai:'unknown',likeness:'none'};
  now+=60000;await call('a','submit-review',400,{...submission,rightsAttested:false});await call('a','submit-review',400,{...submission,reviewConsent:false});await call('b','submit-review',404,submission);
  const submitted=await call('a','submit-review',201,submission);assert.equal(submitted.status,'pending');assert.equal((await call('a','submit-review',200,submission)).status,'duplicate');assert.deepEqual((await call('b','submissions',200)).submissions,[]);
  const snapshot=(await call('owner','submissions',200)).submissions[0];assert.equal(snapshot.title,privateDraft.title);assert.equal(snapshot.rights_reference,submission.rightsReference);assert.equal(Object.hasOwn(snapshot,'account_id'),false);
  await call('a','save-draft',200,{...privateDraft,draft,revision:1,title:'Edited privately'});assert.equal((await call('owner','submissions',200)).submissions[0].title,privateDraft.title);
  const moderate={submission:submitted.id,decision:'approved_for_review',note:'Synthetic review'};await call('b','moderate',404,moderate);await call('owner','moderate',400,{...moderate,decision:'publish'});assert.equal((await call('owner','moderate',409,moderate)).status,'rights_review_required');await call('owner','moderate',200,{...moderate,decision:'rejected'});
  const second=await call('a','submit-review',201,{...submission,revision:2,request:randomUUID(),ai:'no'});assert.equal((await call('owner','moderate',200,{...moderate,submission:second.id})).status,'approved_for_review');await call('owner','moderate',409,{...moderate,submission:second.id,decision:'rejected'});
  await call('a','consent',200,{generation:0,enable:false});assert.deepEqual((await call('owner','submissions',200)).submissions,[]);assert.deepEqual((await call('a','drafts',200)).drafts,[]);assert.equal((await call('b','drafts',200)).drafts.length,1);
  await call('a','consent',409,{generation:0,enable:true});await call('a','consent',200,{generation:1,enable:true});await call('a','save-draft',409,privateDraft);
  now+=60000;for(let i=0;i<20;i++)await call('a','consent',200,{generation:1,enable:true});await call('a','consent',429,{generation:1,enable:true});
  assert.equal((await call('b','drafts',200)).drafts.length,1);
  await assert.rejects(inRole(api,'SELECT * FROM lityfied_studio.drafts'),/permission denied/i);await assert.rejects(inRole(api,'SELECT * FROM lityfied_adult.accounts'),/permission denied/i);await assert.rejects(inRole(other,'SELECT * FROM lityfied_studio.browse_templates()'),/permission denied/i);
  assert.deepEqual(await studioUnavailable().json(),{enabled:false,status:'unavailable'});console.log('PASS',checks,'real loopback HTTP assertions; actual restricted PGlite grants, two-account isolation, immutable moderated review, consent deletion and fail-closed status');
 }finally{if(server)await new Promise(r=>server.close(r));await db.close();}
});
