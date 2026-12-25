import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { getSentLookup, reconcileSent } = require('../ops/lityfied-ack-gmail-reconcile.cjs');
const { PGlite } = await import(process.env.PGLITE_TEST_MODULE || '@electric-sql/pglite');
const db = new PGlite();
try {
 for (const name of ['lityfied-inquiries-review.sql','lityfied-inquiry-acknowledgment-staged.sql','lityfied-inquiry-dispatcher-staged.sql'])
  await db.exec(await fs.readFile(new URL('../ops/'+name,import.meta.url),'utf8'));
 const query=(sql,...args)=>db.query(sql,args).then(x=>x.rows);
 const submit=(ref,email,ack,lang)=>query("SELECT lityfied_intake.submit_with_ack($1,'guild',$2,'Synthetic','US','Synthetic adult fixture only',$3,$4) AS decision",ref,email,ack,lang).then(r=>r[0].decision);
 const verify=(ref,allowed)=>query('SELECT lityfied_intake.record_ack_verdict($1,$2) AS ok',ref,allowed).then(r=>r[0].ok);
 const claim=ref=>query('SELECT * FROM lityfied_intake.claim_ack($1)',ref);
 const settle=(ref,token,proof)=>query('SELECT lityfied_intake.settle_ack($1,$2,$3,$4) AS accepted',ref,token,proof.status,proof.messageId).then(r=>r[0].accepted);
 const old='a'.repeat(64), good='b'.repeat(64), uncertain='c'.repeat(64);
 assert.equal(await submit(old,'none@example.org',false,null),'received');
 assert.equal(await submit(old,'none@example.org',true,'en'),'duplicate');
 assert.equal(await verify(old,true),false);
 assert.deepEqual(await claim(old),[]);
 assert.equal(await submit(good,'one@example.org',true,'pt'),'received');
 assert.deepEqual(await claim(good),[]);
 assert.equal(await verify(good,true),true);
 const [claimed]=await claim(good);
 assert.equal(claimed.locale,'pt');
 const lookup=getSentLookup(claimed);
 const simulatedGmail={listSent:async options=>{
  assert.equal(options.q,lookup.q);
  return {messages:[{id:'simulated_sent'}]};
 },getMetadata:async()=>({id:'simulated_sent',labelIds:['SENT'],payload:{headers:[
  {name:'Message-ID',value:lookup.messageId},{name:'To',value:claimed.recipient}]}})};
 assert.equal(await settle(good,claimed.claim_token,await reconcileSent(claimed,simulatedGmail)),true);
 assert.equal(await settle(good,claimed.claim_token,await reconcileSent(claimed,simulatedGmail)),false);
 assert.deepEqual(await claim(good),[]);
 assert.equal(await submit(uncertain,'two@example.org',true,'ar'),'received');
 await verify(uncertain,true);
 const [ambiguous]=await claim(uncertain);
 const outcome=await reconcileSent(ambiguous,{listSent:async()=>{throw Error('synthetic timeout')},getMetadata:async()=>{throw Error('must not call')}});
 assert.deepEqual(outcome,{status:'review',messageId:null});
 assert.equal(await settle(uncertain,ambiguous.claim_token,outcome),true);
 assert.deepEqual(await claim(uncertain),[]);
 assert.deepEqual(await query('SELECT status,provider_message_id FROM lityfied_intake.acknowledgments ORDER BY fingerprint'),[
  {status:'sent',provider_message_id:'simulated_sent'},{status:'review',provider_message_id:null}]);
 console.log('PASS disposable PostgreSQL consent, claim, Gmail metadata reconciliation, settlement and replay rejection; no external sends');
}finally{await db.close()}
