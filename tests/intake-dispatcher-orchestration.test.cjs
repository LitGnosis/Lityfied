'use strict';
const {test}=require('node:test');
const {dispatchInquiryReceipt}=require('../ops/lityfied-inquiry-dispatcher.cjs');
async function fixtures(dispatchInquiryReceipt) {
 const check=(t,m)=>{if(!t)throw Error(m)};
 const ref='a'.repeat(64), token='10000000-0000-4000-8000-000000000001', now=Date.now(), recipient='adult@example.invalid';
 const make=(patch={}, itemPatch={})=>{
  const calls=[]; let locked=false;
  const deps={
   enabled:true,now:()=>now,
   claim:async r=>{calls.push(['claim',r]);if(locked)return null;locked=true;return {reference:r,claim_token:token,recipient,locale:'hi',details:'never shared',...itemPatch}},
   verify:async x=>{calls.push(['verify',x]);return {...x,consent:true,suppressed:false,checkedAtMs:now}},
   send:async x=>{calls.push(['send',x]);return {...x,accepted:true,messageId:'gmail_1'}},
   settle:async (...args)=>{calls.push(['settle',...args]);return true},
   ...patch,
  };return {calls,deps};
 };
 let x=make({enabled:false});check(await dispatchInquiryReceipt(ref,x.deps)==='disabled'&&x.calls.length===0,'disabled');
 x=make();check(await dispatchInquiryReceipt(ref+'\n',x.deps)==='unavailable'&&x.calls.length===0,'strict fingerprint');
 x=make();check(await dispatchInquiryReceipt(ref,x.deps)==='sent','sent');
 check(x.calls.map(v=>v[0]).join()==='claim,verify,send,settle','order');
 check(Object.keys(x.calls[2][1]).sort().join()==='locale,recipient,reference'&&x.calls[2][1].locale==='hi','minimum exact provider payload');
 check(x.calls[3].join()==='settle,'+ref+','+token+',sent,gmail_1','bind settlement');
 for(const patch of [{suppressed:true},{consent:false},{checkedAtMs:now-15001},{checkedAtMs:now+1},{locale:'en'},{recipient:'other@example.invalid'},{reference:'b'.repeat(64)}]){
  x=make({verify:async q=>({...q,suppressed:false,consent:true,checkedAtMs:now,...patch})});
  check(await dispatchInquiryReceipt(ref,x.deps)==='review'&&!x.calls.some(v=>v[0]==='send'),'block mismatched verdict '+JSON.stringify(patch));
 }
 x=make({verify:async()=>{throw Error('offline')}});
 check(await dispatchInquiryReceipt(ref,x.deps)==='review'&&!x.calls.some(v=>v[0]==='send'),'verifier unavailable');
 x=make({send:async()=>{throw Error('ambiguous')}});
 check(await dispatchInquiryReceipt(ref,x.deps)==='review'&&await dispatchInquiryReceipt(ref,x.deps)==='not_claimed','ambiguous provider is not replayed');
 x=make({send:async q=>({...q,accepted:true,messageId:'id\n'})});
 check(await dispatchInquiryReceipt(ref,x.deps)==='review','invalid provider receipt');
 x=make({settle:async()=>false});
 check(await dispatchInquiryReceipt(ref,x.deps)==='review_unsettled'&&await dispatchInquiryReceipt(ref,x.deps)==='not_claimed','failed settlement is not replayed');
 x=make({}, {locale:'xx'});check(await dispatchInquiryReceipt(ref,x.deps)==='review'&&!x.calls.some(v=>v[0]==='send'),'unsupported locale');
 x=make();const outcomes=await Promise.all([dispatchInquiryReceipt(ref,x.deps),dispatchInquiryReceipt(ref,x.deps)]);
 check(outcomes.includes('sent')&&outcomes.includes('not_claimed')&&x.calls.filter(v=>v[0]==='send').length===1,'one concurrent attempt with atomic claim');
 return '18 safety fixture assertions passed';
}

test('staged inquiry acknowledgment is consent-bound and never resends', async()=>{await fixtures(dispatchInquiryReceipt)});
