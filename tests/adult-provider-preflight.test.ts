import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
import {parseScopedPgUrl,sameDatabaseDistinctRoles} from '../lib/lityfied-pg';
import {adultRoleReady} from '../lib/lityfied-adult-db-policy.mjs';
import {runProviderPreflight} from '../scripts/verify-adult-provider-preflight';
const direct='postgresql://adult_role:test@db.example.test/postgres?sslmode=verify-full';
const sync='postgresql://sync_role:test@db.example.test:5432/postgres';
const pool='postgresql://adult_role.abcdefghijklmnopqrst:test@aws-0-example.pooler.supabase.com:5432/postgres?sslmode=verify-full';
const poolSync='postgresql://sync_role.abcdefghijklmnopqrst:test@aws-0-example.pooler.supabase.com:5432/postgres';
test('scope refuses URL authority overrides, weak TLS, duplicate parameters, ambiguous database and wrong Supabase mode/tenant',()=>{
 assert.equal(parseScopedPgUrl(direct).role,'adult_role');assert.ok(sameDatabaseDistinctRoles(direct,sync));
 for(const v of ['?host=other.example.test','?user=owner','?password=other','?port=6432','?options=-c%20role=owner','?sslmode=require','?ssl=false','?sslrootcert=/tmp/ca','?sslmode=verify-full&sslmode=verify-full','?sslmode=verify-full#fragment']){
  assert.throws(()=>parseScopedPgUrl(direct.split('?')[0]+v),v);
 }
 assert.ok(sameDatabaseDistinctRoles(pool,poolSync));assert.equal(parseScopedPgUrl(pool).tenant,'abcdefghijklmnopqrst');
 assert.equal(sameDatabaseDistinctRoles(pool,poolSync.replace('abcdefghijklmnopqrst','abcdefghijklmnopqrsx')),false);
 assert.equal(sameDatabaseDistinctRoles(pool,poolSync.replace('sync_role','adult_role')),false);
 assert.equal(sameDatabaseDistinctRoles(direct,sync.replace('db.example.test','other.example.test')),false);
 assert.throws(()=>parseScopedPgUrl(pool.replace(':5432',':6543')));
 assert.throws(()=>parseScopedPgUrl(pool.replace('.abcdefghijklmnopqrst','')));
});
test('private preflight cannot connect without explicit approval, both scopes and pepper; outputs only sanitized diagnostic',async()=>{
 assert.deepEqual(await runProviderPreflight({}),{ready:false,stage:'operator_confirmation_missing'});
 assert.deepEqual(await runProviderPreflight({LITYFIED_PROVIDER_PREFLIGHT_CONFIRMED:'YES'}),{ready:false,stage:'required_configuration_missing'});
 const env={LITYFIED_PROVIDER_PREFLIGHT_CONFIRMED:'YES',LITYFIED_ADULT_DATABASE_URL:pool,LITYFIED_CLOUD_SYNC_DATABASE_URL:poolSync.replace('abcdefghijklmnopqrst','abcdefghijklmnopqrsx'),LITYFIED_ADULT_AUTH_PEPPER:'x'.repeat(40)};
 assert.deepEqual(await runProviderPreflight(env),{ready:false,stage:'database_scope_mismatch'});
});
test('new adult least-privilege predicate denies DB/schema/table grants and elevated role membership in actual isolated SQL engine',async()=>{
 const moduleName='@electric-sql/pglite';const {PGlite}=await import(moduleName);const db=new PGlite();const role='gate_adult_app';let schema='';
 try{
  await db.exec(await fs.readFile(new URL('../ops/lityfied-adult-accounts.sql',import.meta.url),'utf8'));
  const source=await fs.readFile(new URL('../ops/lityfied-adult-accounts.sql',import.meta.url),'utf8');
  const grants=source.split('\n').filter(x=>x.startsWith('-- GRANT ')).map(x=>x.slice(3).replaceAll('lityfied_adult_app',role)).join('\n');
  await db.exec('CREATE ROLE '+role+' LOGIN;'+grants);
  const check=async()=>{await db.exec('SET SESSION AUTHORIZATION '+role);try{return await adultRoleReady(async(sql:string,args:unknown[]=[])=> (await db.query(sql,args)).rows);}finally{await db.exec('RESET SESSION AUTHORIZATION;SET SESSION AUTHORIZATION postgres;');}};
  assert.equal(await check(),true);
  await db.exec('ALTER TABLE lityfied_adult.accounts DISABLE ROW LEVEL SECURITY');assert.equal(await check(),false);
  await db.exec('ALTER TABLE lityfied_adult.accounts ENABLE ROW LEVEL SECURITY');assert.equal(await check(),true);
  await db.exec('GRANT SELECT ON lityfied_adult.accounts TO '+role);assert.equal(await check(),false);
  await db.exec('REVOKE SELECT ON lityfied_adult.accounts FROM '+role);assert.equal(await check(),true);
  await db.exec('CREATE SCHEMA lityfied_extra;GRANT USAGE ON SCHEMA lityfied_extra TO '+role);assert.equal(await check(),false);
  await db.exec('REVOKE USAGE ON SCHEMA lityfied_extra FROM '+role);assert.equal(await check(),true);
  await db.exec('CREATE ROLE other_group; GRANT other_group TO '+role);assert.equal(await check(),false);
 }finally{await db.close();}
});

// Runtime startup probe must be opt-in, flag-off, bounded and report only known markers.
test('Render startup probe is opt-in, fail-open for web availability and cannot run when accounts enabled',async()=>{
 const {createRequire}=await import('node:module');const {inspectStartup}=createRequire(import.meta.url)('../scripts/passport-provider-startup.cjs');
 let calls=0;const good=(...args:unknown[])=>{calls++;assert.equal((args[2] as {timeout:number}).timeout,18000);return {status:0,stdout:JSON.stringify({ready:true,stage:'provider_readiness_passed'}),stderr:'never emit provider diagnostics'};};
 assert.equal(inspectStartup({},good),null);assert.equal(calls,0);
 const enabled={LITYFIED_PROVIDER_PREFLIGHT_CONFIRMED:'YES'};
 assert.deepEqual(inspectStartup({...enabled,ENABLE_LITYFIED_ADULT_ACCOUNTS:'true'},good),{ready:false,stage:'refused_active_account_flags'});assert.equal(calls,0);
 assert.deepEqual(inspectStartup(enabled,good),{ready:true,stage:'provider_readiness_passed'});
 assert.deepEqual(inspectStartup(enabled,()=>({status:2,stdout:'not JSON secret-like provider text'})),{ready:false,stage:'probe_unavailable'});
 assert.deepEqual(inspectStartup(enabled,()=>({status:0,stdout:'{"ready":true,"stage":"unknown"}'})),{ready:false,stage:'invalid_probe_response'});
});
