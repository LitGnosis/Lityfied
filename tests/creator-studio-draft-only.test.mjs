import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomBytes,randomUUID,createHmac} from 'node:crypto';
import {ADULT_COOKIE} from '../lib/lityfied-adult-account.mjs';
import {createStudioService,STUDIO_DRAFT_ROUTINES,STUDIO_ROUTINES} from '../lib/lityfied-studio-http.mjs';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
test('default draft-only mode enforces exact restricted database scope and two-account privacy',async()=>{
 const db=new PGlite(),pepper=randomBytes(48).toString('base64url'),origin='https://lityfied.com',role='studio_draft_app';
 const q=(s,a=[])=>db.query(s,a);let queue=Promise.resolve(),now=60_000;
 const asRole=(name,s,a=[])=>{const p=queue.then(async()=>{await db.exec('SET SESSION AUTHORIZATION '+name);try{return (await q(s,a)).rows;}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;');}});queue=p.catch(()=>{});return p;};
 const fixtures={};
 try{
  for(const f of ['lityfied-adult-accounts.sql','lityfied-studio-staged.sql'])await db.exec(await fs.readFile(new URL('../ops/'+f,import.meta.url),'utf8'));
  await db.exec('CREATE ROLE '+role+' LOGIN; CREATE SCHEMA lityfied_other; REVOKE ALL ON SCHEMA lityfied_other FROM PUBLIC; CREATE TABLE lityfied_other.private_records (secret text); REVOKE ALL ON TABLE lityfied_other.private_records FROM PUBLIC;');
  for(const [name,kind] of [['a','player'],['b','client'],['owner','owner']]){
   const id=randomUUID(),token=randomBytes(32).toString('base64url');fixtures[name]={id,cookie:ADULT_COOKIE+'='+token};const digest=createHmac('sha256',pepper).update('adult-session-v1\0'+token).digest('hex');
   await q('INSERT INTO lityfied_adult.accounts(id,email,role,salt,verifier,mfa_envelope) VALUES($1,$2,$3,$4,$5,$6)',[id,name+'@example.test',kind,'a'.repeat(32),'b'.repeat(64),kind==='owner'?'A'.repeat(64):null]);
   await q("INSERT INTO lityfied_adult.sessions(digest,account_id,expires_at,last_seen) VALUES($1,$2,now()+interval '1 hour',now())",[digest,id]);
  }
  const svc=createStudioService({query:(s,a)=>asRole(role,s,a),pepper,origin,accountReady:async()=>true,clock:()=>now});
  async function call(who,action,expected,body,extra={}){
   const h={Cookie:fixtures[who]?.cookie||'',Origin:origin,'Sec-Fetch-Site':'same-origin',...(body!==undefined?{'Content-Type':'application/json'}:{}),...extra};
   const r=await svc.handle(new Request(origin+'/adult/api/studio/'+action,{method:body===undefined?'GET':'POST',headers:h,...(body===undefined?{}:{body:JSON.stringify(body)})}),action);
   const v=await r.json();assert.equal(r.status,expected,JSON.stringify({action,who,v}));assert.equal(r.headers.get('Cache-Control'),'no-store, private');return v;
  }
  assert.equal(STUDIO_DRAFT_ROUTINES.length,4);assert.equal(STUDIO_ROUTINES.length,8);
  await call('','status',503);
  await db.exec('GRANT USAGE ON SCHEMA lityfied_adult,lityfied_studio TO '+role+'; GRANT EXECUTE ON FUNCTION '+STUDIO_DRAFT_ROUTINES.join(',')+' TO '+role+';');
  assert.deepEqual(await call('','status',200),{enabled:true,status:'private_metadata_only'});
  for(const [grant,revoke] of [
   ['GRANT SELECT(title) ON lityfied_studio.drafts TO '+role,'REVOKE SELECT(title) ON lityfied_studio.drafts FROM '+role],
   ['GRANT USAGE ON SCHEMA lityfied_other TO '+role,'REVOKE USAGE ON SCHEMA lityfied_other FROM '+role],
   ['GRANT EXECUTE ON FUNCTION lityfied_studio.browse_templates() TO '+role,'REVOKE EXECUTE ON FUNCTION lityfied_studio.browse_templates() FROM '+role],
   ['CREATE POLICY unsafe ON lityfied_studio.drafts FOR SELECT TO PUBLIC USING(true)','DROP POLICY unsafe ON lityfied_studio.drafts'],
  ]){await db.exec(grant);await call('','status',503);await db.exec(revoke);await call('','status',200);}
  await call('','drafts',401);
  for(const x of ['templates','submissions'])await call('owner',x,404);
  for(const x of ['submit-review','moderate','upload','publish'])await call('owner',x,404,{});
  await call('a','drafts',403,undefined,{'Sec-Fetch-Site':'cross-site'});
  const a0=await call('a','drafts',200);assert.equal(a0.enabled,false);assert.deepEqual(a0.drafts,[]);
  const draft={generation:0,draft:null,revision:0,request:randomUUID(),template:null,title:'Private scene plan',format:'animation',concept:'Original abstract planning'};
  await call('a','save-draft',403,draft);
  await call('a','consent',200,{generation:0,enable:true});
  for(const concept of ['contact person@example.test','https://private.test/source','password: secret','4111 1111 1111 1111'])await call('a','save-draft',400,{...draft,concept});
  await call('a','save-draft',400,{...draft,template:randomUUID()});
  const saved=await call('a','save-draft',200,draft);assert.equal(saved.status,'saved');
  assert.equal((await call('a','save-draft',200,draft)).status,'duplicate');
  assert.equal((await call('a','drafts',200)).drafts[0].title,draft.title);
  assert.deepEqual((await call('b','drafts',200)).drafts,[]);assert.deepEqual((await call('owner','drafts',200)).drafts,[]);
  await call('b','consent',200,{generation:0,enable:true});
  await call('b','save-draft',404,{...draft,draft:saved.id,revision:1});
  const b=await call('b','save-draft',200,{...draft,request:randomUUID(),title:'Separate adult plan'});
  assert.notEqual(b.id,saved.id);
  const edit={...draft,draft:saved.id,revision:1,title:'Edited private plan'};
  await call('a','save-draft',200,edit);await call('a','save-draft',409,edit);
  await call('a','consent',200,{generation:0,enable:false});
  const cleared=await call('a','drafts',200);assert.equal(cleared.enabled,false);assert.equal(cleared.generation,1);assert.deepEqual(cleared.drafts,[]);
  assert.equal((await call('b','drafts',200)).drafts.length,1);
  await call('a','consent',409,{generation:0,enable:true});
  await assert.rejects(asRole(role,'SELECT title FROM lityfied_studio.drafts'),/permission denied/i);
  await assert.rejects(asRole(role,'SELECT * FROM lityfied_other.private_records'),/permission denied/i);
  console.log('PASS draft-only exact four grants, other-schema/column/policy denial, review/publication excluded, no consent/no write, two-account and owner isolation, stale edit and erase');
 }finally{await db.close();}
});
