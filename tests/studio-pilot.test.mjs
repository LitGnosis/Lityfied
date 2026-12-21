import test from 'node:test';
import assert from 'node:assert/strict';
import {checkout,enabled,receipt} from '../lib/studio-pilot/service.mjs';
import {quote,agencyCredit} from '../public/studio-pilot/pricing.mjs';
for(const [plan,terms,now,balance] of [
 ['skit','deposit',14850,14850],['anime','deposit',39850,39850],['franchise','deposit',74850,74850],
 ['skit','full',28215,0],['anime','full',75715,0],['franchise','full',142215,0],
 ['signal','monthly',49900,0],['orbit','monthly',89900,0],['continuum','monthly',129900,0]
])test(plan+' '+terms,()=>{
 const order={plan,terms,id:'demo',session_id:'session',partner:'demo',amount:1};
 const payload=checkout(order,'https://example.com');
 assert.equal(payload.line_items[0].price_data.unit_amount,now);
 assert.equal(payload.mode,terms==='monthly'?'subscription':'payment');
 const s={id:'session',metadata:payload.metadata,amount_subtotal:now,mode:payload.mode,currency:'usd',payment_status:'paid',livemode:false};
 assert.deepEqual(receipt(order,s),{paid:now,balance,credit:Math.round(now/5)});
 for(const change of [{livemode:true},{id:'other'},{amount_subtotal:1},{currency:'eur'},{payment_status:'unpaid'},{metadata:{}}])
   assert.throws(()=>receipt(order,{...s,...change}));
});
test('fail closed',()=>{
 assert.ok(!enabled({}));
 assert.ok(!enabled({STUDIO_PILOT:'sandbox',STUDIO_TEST_KEY:'sk_live_invalid',STUDIO_TEST_DATABASE:'test',STUDIO_TEST_WEBHOOK:'test',STUDIO_TEST_ORIGIN:'https://example.com'}));
 assert.throws(()=>quote('constructor','full'));
 assert.throws(()=>quote('orbit','deposit'));
 assert.throws(()=>quote('anime','monthly'));
 assert.equal(agencyCredit(75715,10000),13143);
});
