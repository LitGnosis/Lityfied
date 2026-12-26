import test from 'node:test';
import assert from 'node:assert/strict';
import {privateBestRoleReady,PRIVATE_BEST_ROLE_READY_SQL} from '../lib/private-best-policy.mjs';

test('private Arcade reader fails closed on ambiguous, failed or missing role checks',async()=>{
 for(const rows of [null,[],[{}],[{ready:'true'}],[{ready:false}],[{ready:true},{ready:true}]]){
  assert.equal(await privateBestRoleReady(async()=>rows),false);
 }
 assert.equal(await privateBestRoleReady(async()=>{throw new Error('offline')}),false);
 assert.equal(await privateBestRoleReady(async sql=>{
  assert.equal(sql,PRIVATE_BEST_ROLE_READY_SQL);
  return [{ready:true}];
 }),true);
});

test('private best role allows only the session-derived SQL read',()=>{
 assert.match(PRIVATE_BEST_ROLE_READY_SQL,/personal_best\(text\)/);
 assert.doesNotMatch(PRIVATE_BEST_ROLE_READY_SQL,/board\(text\)/);
});
