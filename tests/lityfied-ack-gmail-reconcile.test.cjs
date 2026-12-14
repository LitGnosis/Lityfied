'use strict';
const t=require('node:test'),a=require('node:assert/strict');
const {getSentLookup,reconcileSent}=require('../ops/lityfied-ack-gmail-reconcile.cjs');
const claim={claim_token:'88ea1d95-414d-4013-b1d1-a6d18c9626f0',recipient:'one@example.org'};
const mid='<ack-'+claim.claim_token+'@lityfied.com>';
const one={id:'abcd123',labelIds:['SENT'],payload:{headers:[{name:'Message-ID',value:mid},{name:'To',value:'one@example.org'}]}};
const page={messages:[{id:one.id}]};
const review={status:'review',messageId:null};
const adapter=(result=page,payload=one)=>({listSent:async()=>result,getMetadata:async()=>payload});
t.test('uses only an opaque Message-ID and minimal metadata, no inquiry or recipient in lookup',async()=>{
 const x=getSentLookup(claim);
 a.equal(x.q,'rfc822msgid:'+mid);a.ok(!x.q.includes(claim.recipient));a.deepEqual(x.labelIds,['SENT']);
 const proof=await reconcileSent(claim,{listSent:async q=>{a.deepEqual(q,{q:x.q,labelIds:['SENT'],maxResults:2});return page;},
  getMetadata:async q=>{a.deepEqual(q,{id:one.id,format:'metadata',metadataHeaders:['Message-ID','To','Cc','Bcc']});return one;}});
 a.deepEqual(proof,{status:'sent',messageId:one.id});
});
t.test('zero hits, duplicate hits, paginated hits, and outages never authorize resend',async()=>{
 for(const p of [{},{messages:[]},{messages:[{id:one.id},{id:'second'}]},{...page,nextPageToken:'more'}])
  a.deepEqual(await reconcileSent(claim,adapter(p)),review);
 a.deepEqual(await reconcileSent(claim,{...adapter(),listSent:async()=>{throw Error('provider unavailable');}}),review);
});
t.test('requires exact one recipient and Message-ID, matching message id and trustworthy SENT metadata',async()=>{
 for(const payload of [{...one,id:'other'},{...one,labelIds:['INBOX']},{...one,labelIds:['SENT','DRAFT']}, 
  ...[{name:'To',value:'other@example.org'},{name:'Cc',value:'second@example.org'},{name:'Bcc',value:'third@example.org'},{name:'Message-ID',value:'different'}].map(h=>({...one,payload:{headers:[...one.payload.headers,h]}}))])
  a.deepEqual(await reconcileSent(claim,adapter(page,payload)),review);
});
t.test('invalid claim does not contact Gmail',async()=>{
 for(const x of [{...claim,recipient:'One@example.org'}, {...claim,claim_token:'bad'}, {...claim,recipient:'one@example.org two@example.org'}]){
  let called=false;
  const r=await reconcileSent(x,{listSent:async()=>{called=true;},getMetadata:async()=>{called=true;}});
  a.equal(called,false);a.deepEqual(r,review);
 }
});
