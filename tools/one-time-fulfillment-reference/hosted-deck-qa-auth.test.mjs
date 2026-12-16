import assert from 'node:assert/strict';
import test from 'node:test';
import {createQaBuyerAuth} from './hosted-deck-qa-auth.mjs';
test('controlled mailbox proof is single-use, expiry-bound and required for session',async()=>{
 let now=0, code;
 const auth=createQaBuyerAuth({inbox:'buyer@example.invalid',adultOperatorApproved:true,key:Buffer.alloc(32,1),now:()=>now,sendCode:async m=>{assert.equal(m.recipient,'buyer@example.invalid');code=m.code;return true;}});
 assert.equal(auth.verify('buyer@example.invalid'),null);
 await auth.issue('other@example.invalid');assert.equal(code,undefined);
 await auth.issue('buyer@example.invalid');assert.equal(auth.redeem('a'.repeat(64)),null);
 const session=auth.redeem(code);
 assert.equal(auth.redeem(code),null);assert.equal(auth.verify(session).email,'buyer@example.invalid');
 assert.equal(auth.verify(session.replace(/^./,session[0]==='0'?'1':'0')),null);
 now+=1800000;assert.equal(auth.verify(session),null);
 await auth.issue('buyer@example.invalid');now+=600000;assert.equal(auth.redeem(code),null);
});
