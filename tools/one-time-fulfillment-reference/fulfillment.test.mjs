import test from 'node:test';import assert from 'node:assert/strict';
import {createFulfillment} from './fulfillment.mjs';
const pay={id:"pi_fixture",object:"payment_intent",status:"succeeded",livemode:false,currency:"usd",amount_received:900,latest_charge:{id:"ch_fixture",object:"charge",livemode:false,payment_intent:"pi_fixture",currency:"usd",amount:900,amount_captured:900,paid:true,captured:true,refunded:false,disputed:false,amount_refunded:0}};
const sess={id:"cs_test_fixture",object:"checkout.session",mode:"payment",status:"complete",payment_status:"paid",livemode:false,payment_link:"plink_fixture",payment_intent:"pi_fixture",currency:"usd",amount_total:900,customer_details:{email:"fixed@example.invalid"}};
test('one-time delivery requires a verified exact captured charge',async()=>{
 let pools=0,status;
 const pool={connect:async()=>{pools++;return {query:async(sql,args)=>{if(sql.includes(".orders"))status=args[6];return {rowCount:sql.includes(".holds")?0:1,rows:[]};},release(){}};}};
 const build=({session={},charge={},event={}}={})=>createFulfillment({stripe:{webhooks:{constructEvent:()=>({id:"evt_fixture",object:"event",livemode:false,type:"checkout.session.completed",data:{object:{id:sess.id}},...event})},checkout:{sessions:{retrieve:async()=>({...sess,...session}),listLineItems:async()=>({has_more:false,data:[{price:{id:"price_fixture",type:"one_time",currency:"usd",unit_amount:900},quantity:1,amount_subtotal:900,amount_discount:0}]})}},paymentIntents:{retrieve:async()=>({...pay,latest_charge:{...pay.latest_charge,...charge}})}},pool,webhookSecret:"fixture",catalog:{price_fixture:{enabled:true,paymentLink:"plink_fixture",currency:"usd",amountMinor:900,sku:"test-only"}},privateRoot:"unused",live:false});
 for(const [f,expected] of [[{},"granted"],[{charge:{captured:false}},503],[{charge:{amount_refunded:undefined}},503],[{charge:{amount_captured:800}},503],[{charge:{livemode:true}},503],[{charge:{payment_intent:"pi_other"}},503],[{session:{id:"cs_test_other"}},503],[{event:{context:"acct_other"}},400],[{charge:{refunded:true,amount_refunded:50}},"held"]]){
  const before=pools;const invoke=()=>build(f).handle(Buffer.from("synthetic"),"fixture");
  if(typeof expected==="number"){await assert.rejects(invoke(),{status:expected});assert.equal(pools,before);}
  else{await invoke();assert.equal(status,expected);}
 }
});
