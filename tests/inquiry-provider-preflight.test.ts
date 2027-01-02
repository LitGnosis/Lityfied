import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
import {inquiryRoleReady} from '../lib/lityfied-inquiry-db-policy.mjs';
import {runInquiryProviderPreflight} from '../scripts/verify-inquiry-provider-preflight';
import {GET,POST} from '../app/api/inquiries/route';
test('operator preflight is explicit, disabled-first and rejects weak TLS without network',async()=>{
 assert.deepEqual(await runInquiryProviderPreflight({}),{ready:false,stage:'operator_confirmation_missing'});
 assert.deepEqual(await runInquiryProviderPreflight({LITYFIED_INQUIRY_PREFLIGHT_CONFIRMED:'YES',ENABLE_LITYFIED_INQUIRIES:'true'}),{ready:false,stage:'refused_active_inquiry_flags'});
 assert.deepEqual(await runInquiryProviderPreflight({LITYFIED_INQUIRY_PREFLIGHT_CONFIRMED:'YES'}),{ready:false,stage:'required_configuration_missing'});
 const env={LITYFIED_INQUIRY_PREFLIGHT_CONFIRMED:'YES',LITYFIED_INQUIRY_DATABASE_URL:'postgresql://intake_app:test@db.example.test/postgres?sslmode=require',LITYFIED_INQUIRY_DEDUP_SECRET:'x'.repeat(32)};
 assert.deepEqual(await runInquiryProviderPreflight(env),{ready:false,stage:'verified_tls_readonly'});
});
test('public inquiry route disabled fails closed and weak TLS cannot make status ready',async()=>{
 const keys=['ENABLE_LITYFIED_INQUIRIES','LITYFIED_INQUIRY_DATABASE_URL','LITYFIED_INQUIRY_DEDUP_SECRET'];const old=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 try{delete process.env.ENABLE_LITYFIED_INQUIRIES;const r=await GET();assert.deepEqual(await r.json(),{enabled:false});assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal((await POST(new Request('https://lityfied.com/api/inquiries',{method:'POST'}))).status,503);
 process.env.ENABLE_LITYFIED_INQUIRIES='true';process.env.LITYFIED_INQUIRY_DATABASE_URL='postgresql://intake_app:test@db.example.test/postgres?sslmode=require';process.env.LITYFIED_INQUIRY_DEDUP_SECRET='x'.repeat(32);assert.deepEqual(await (await GET()).json(),{enabled:false});assert.equal((await POST(new Request('https://lityfied.com/api/inquiries',{method:'POST'}))).status,503);
 }finally{for(const key of keys){if(old[key]===undefined)delete process.env[key];else process.env[key]=old[key];}}
});
test('actual isolated PostgreSQL engine refuses overbroad grants and validates exact intake permission, no writes by preflight',async()=>{
 const moduleName='@electric-sql/pglite';const {PGlite}=await import(moduleName);const db=new PGlite();const role='gate_intake_app';
 try{await db.exec(await fs.readFile(new URL('../ops/lityfied-inquiries-review.sql',import.meta.url),'utf8'));await db.exec('CREATE ROLE '+role+' LOGIN;GRANT USAGE ON SCHEMA lityfied_intake TO '+role+';GRANT EXECUTE ON FUNCTION lityfied_intake.submit(text,text,text,text,text,text) TO '+role+';');
 const check=async(ack=false)=>{await db.exec('SET SESSION AUTHORIZATION '+role);try{return await inquiryRoleReady(async(sql:string,args:unknown[]=[])=> (await db.query(sql,args)).rows,ack);}finally{await db.exec('RESET SESSION AUTHORIZATION;SET SESSION AUTHORIZATION postgres;');}};
 assert.equal(await check(),true);assert.equal(await check(true),false);assert.equal((await db.query('SELECT count(*)::int AS n FROM lityfied_intake.inquiries')).rows[0].n,0);
 await db.exec('GRANT SELECT ON lityfied_intake.inquiries TO '+role);assert.equal(await check(),false);await db.exec('REVOKE SELECT ON lityfied_intake.inquiries FROM '+role);assert.equal(await check(),true);
 await db.exec('GRANT EXECUTE ON FUNCTION lityfied_intake.purge_expired() TO '+role);assert.equal(await check(),false);await db.exec('REVOKE EXECUTE ON FUNCTION lityfied_intake.purge_expired() FROM '+role);assert.equal(await check(),true);
 await db.exec(await fs.readFile(new URL('../ops/lityfied-inquiry-acknowledgment-staged.sql',import.meta.url),'utf8'));await db.exec('GRANT EXECUTE ON FUNCTION lityfied_intake.submit_with_ack(text,text,text,text,text,text,boolean,text) TO '+role);assert.equal(await check(true),true);assert.equal(await check(false),false);
 await db.exec('CREATE TABLE public.private_fixture(v text);GRANT SELECT ON public.private_fixture TO '+role);assert.equal(await check(true),false);await db.exec('REVOKE SELECT ON public.private_fixture FROM '+role);assert.equal(await check(true),true);
 await db.exec('CREATE SCHEMA lityfied_adult');assert.equal(await check(true),false);
 }finally{await db.close();}
});
