import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {validatePurchase} from './fulfillment.mjs';
const preview=JSON.parse(readFileSync(new URL('./catalog-preview.json',import.meta.url),'utf8'));
test('IB54 and SO60 preview terms are exact and both reject a paid Checkout shape',()=>{
 assert.equal(preview.status,'disabled_preview');
 assert.deepEqual(preview.products.map(x=>[x.sku,x.amountMinor,x.currency,x.enabled]),[['IB54',1499,'usd',false],['SO60',1999,'usd',false]]);
 for(const entry of preview.products){
  assert.deepEqual(Object.keys(entry).sort(),['amountMinor','currency','deliveryType','enabled','sku']);
  assert.equal(entry.deliveryType,'private_pdf');
  const price='price_fixture', paymentLink='plink_fixture';
  const session={id:'cs_test_Fixture',object:'checkout.session',livemode:false,status:'complete',mode:'payment',payment_status:'paid',currency:'usd',amount_total:entry.amountMinor,payment_intent:'pi_Fixture',payment_link:paymentLink,customer_details:{email:'fixture@example.invalid'}};
  const items={has_more:false,data:[{price:{id:price,type:'one_time',currency:'usd',unit_amount:entry.amountMinor},quantity:1,amount_subtotal:entry.amountMinor,amount_discount:0}]};
  const fixture={...entry,paymentLink};
  assert.equal(validatePurchase(session,items,{[price]:fixture},false),null);
  assert.equal(validatePurchase(session,items,{[price]:{...fixture,enabled:true}},false)?.sku,entry.sku); // control only
 }
});
