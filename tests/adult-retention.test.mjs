import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
const root=new URL('../ops/',import.meta.url);
test('operator-only retention leaves accounts, active credentials, recent revoked sessions and private schema untouched',async()=>{
 const db=new PGlite();const exec=f=>db.exec(f);const read=async(q,args=[]) => (await db.query(q,args)).rows;
 try{
  await exec(await fs.readFile(new URL('lityfied-adult-accounts.sql',root),'utf8'));await exec(await fs.readFile(new URL('lityfied-adult-retention.sql',root),'utf8'));
  await exec("CREATE ROLE test_runtime LOGIN; GRANT USAGE ON SCHEMA lityfied_adult TO test_runtime; GRANT EXECUTE ON FUNCTION lityfied_adult.ready() TO test_runtime; CREATE ROLE test_sync LOGIN; GRANT USAGE ON SCHEMA lityfied_adult TO test_sync;");
  await exec("INSERT INTO lityfied_adult.accounts(id,email,role,salt,verifier) VALUES('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','qa@example.test','player',repeat('a',32),repeat('a',64));");
  await exec("INSERT INTO lityfied_adult.buckets VALUES('old',1,now()-interval '1 hour'),('new',1,now()+interval '1 hour'); INSERT INTO lityfied_adult.challenges(digest,account_id,expires_at) VALUES(repeat('a',64),'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',now()-interval '1 minute'),(repeat('b',64),'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',now()+interval '1 minute');");
  await exec("INSERT INTO lityfied_adult.invites(digest,email,role,expires_at,consumed_at) VALUES(repeat('a',64),'a@example.test','player',now()-interval '1 minute',NULL),(repeat('b',64),'b@example.test','player',now()+interval '1 day',NULL),(repeat('c',64),'c@example.test','player',now()+interval '1 day',now()-interval '8 days'),(repeat('d',64),'d@example.test','player',now()+interval '1 day',now()-interval '1 day');");
  await exec("INSERT INTO lityfied_adult.sessions(digest,account_id,expires_at,revoked_at) VALUES(repeat('a',64),'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',now()-interval '31 days',NULL),(repeat('b',64),'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',now()+interval '8 hours',NULL),(repeat('c',64),'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',now()+interval '8 hours',now()-interval '31 days'),(repeat('d',64),'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',now()-interval '1 day',now()-interval '1 day');");
  const perms=await read("SELECT has_function_privilege('test_runtime','lityfied_adult.prune_ephemeral()','EXECUTE') AS runtime,has_function_privilege('test_sync','lityfied_adult.prune_ephemeral()','EXECUTE') AS sync");assert.deepEqual(perms[0],{runtime:false,sync:false});
  const result=(await read('SELECT lityfied_adult.prune_ephemeral() AS result'))[0].result;assert.deepEqual(result,{challenges:1,invites:2,buckets:1,sessions:2});
  assert.equal((await read('SELECT count(*)::integer AS n FROM lityfied_adult.accounts'))[0].n,1);
  assert.deepEqual((await read('SELECT key FROM lityfied_adult.buckets')).map(x=>x.key),['new']);
  for(const [name,kept] of [['challenges',['b']],['invites',['b','d']],['sessions',['b','d']]])assert.deepEqual((await read(`SELECT left(digest,1) AS key FROM lityfied_adult.${name} ORDER BY digest`)).map(x=>x.key),kept);
  assert.deepEqual((await read('SELECT lityfied_adult.prune_ephemeral() AS result'))[0].result,{challenges:0,invites:0,buckets:0,sessions:0});
 }finally{await db.close();}
});
