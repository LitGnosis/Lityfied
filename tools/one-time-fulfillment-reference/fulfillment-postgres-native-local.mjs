// Read-only with respect to all deployed systems. Requires a fresh, disposable local
// PostgreSQL database named lgu_fulfillment_fixture and the reviewed additive schema.
// The Stripe SDK is used for signing only; provider and mail calls are fixture stubs.
import pg from "pg";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url), Stripe=require(process.env.STRIPE_TEST_MODULE || 'stripe');
const sdk=new Stripe('sk_test_offline_fixture_no_network');
import {createFulfillment,dispatchOne} from './fulfillment.mjs';
const pool=new pg.Pool({host:"127.0.0.1",port:55474,user:"agent",database:"lgu_fulfillment_fixture",max:6});
const privateRoot=process.env.FIXTURE_PRIVATE;
await mkdir(privateRoot,{recursive:true});
await writeFile(privateRoot+"/proof.txt","synthetic protected file");
try{
 const isolation=(await pool.query("SELECT current_database() AS db, inet_server_addr()::text AS addr, to_regnamespace('lgu_fulfillment') IS NULL AS fresh")).rows[0];
 assert.deepEqual(isolation,{db:'lgu_fulfillment_fixture',addr:'127.0.0.1/32',fresh:true});
 await pool.query(await readFile(process.env.SCHEMA,"utf8"));
 const q=pool.query.bind(pool);
 const secret='whsec_fixture_no_network';
 const config={price_fixture:{enabled:true,sku:'synthetic',paymentLink:'plink_fixture',amountMinor:900,currency:'usd',files:{proof:'proof.txt'}}};
 let part=1;const session=()=>({id:'cs_test_Fixture'+part,object:'checkout.session',livemode:false,status:'complete',mode:'payment',payment_status:'paid',currency:'usd',amount_total:900,payment_intent:'pi_Fixture'+part,payment_link:'plink_fixture',customer_details:{email:'nobody@example.invalid'}});
 const pi=()=>({id:'pi_Fixture'+part,object:'payment_intent',livemode:false,status:'succeeded',currency:'usd',amount_received:900,latest_charge:{id:'ch_Fixture'+part,object:'charge',livemode:false,payment_intent:'pi_Fixture'+part,currency:'usd',amount:900,amount_captured:900,paid:true,captured:true,refunded:false,disputed:false,amount_refunded:0}});
 let canonicalRefund=true,canonicalDispute=false;
 const stripe={charges:{retrieve:async id=>({...pi().latest_charge,id,amount_refunded:canonicalRefund?1:0,disputed:canonicalDispute})},
 disputes:{retrieve:async id=>({id,object:'dispute',livemode:false,charge:pi().latest_charge.id})},webhooks:sdk.webhooks,checkout:{sessions:{retrieve:async()=>session(),listLineItems:async()=>({has_more:false,data:[{price:{id:'price_fixture',type:'one_time',currency:'usd',unit_amount:900},quantity:1,amount_subtotal:900,amount_discount:0}]})}},paymentIntents:{retrieve:async()=>pi()}};
 const app=createFulfillment({stripe,pool,webhookSecret:secret,catalog:config,privateRoot,live:false});
 const event=(n,typ,object)=>({id:'evt_Fixture'+n,object:'event',type:typ,livemode:false,data:{object}});
 const bytes=e=>JSON.stringify(e);
 const sign=payload=>sdk.webhooks.generateTestHeaderString({payload,secret});
 const inject=e=>app.handle(Buffer.from(bytes(e)),sign(bytes(e)));
 const counts=async()=> (await q('SELECT (SELECT count(*)::int FROM lgu_fulfillment.events) events,(SELECT count(*)::int FROM lgu_fulfillment.orders) orders,(SELECT count(*)::int FROM lgu_fulfillment.outbox) messages')).rows[0];
 const e=event(1,'checkout.session.completed',{id:session().id});
 await assert.rejects(app.handle(Buffer.from(bytes(e)+' '),sign(bytes(e))),/Invalid webhook signature/);
 assert.deepEqual(await counts(),{events:0,orders:0,messages:0});
 const blocker=await pool.connect();
 const other=await pool.connect();
 try{
  const [{pid:p1}]=(await blocker.query('SELECT pg_backend_pid() AS pid')).rows;
  const [{pid:p2}]=(await other.query('SELECT pg_backend_pid() AS pid')).rows;
  assert.notEqual(p1,p2);
 }finally{other.release()}
 await blocker.query('BEGIN');
 await blocker.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[session().payment_intent]);
 const competing=[inject(e),inject(e)];
 const pairPromise=Promise.all(competing);
 pairPromise.catch(()=>{});
 try{
  let observed=false;
  for(let i=0;i<100;i++){
   let r=await q("SELECT count(DISTINCT pid)::int AS waiting FROM pg_locks WHERE locktype='advisory' AND NOT granted");
   if(r.rows[0].waiting>=2){observed=true;break;}
   await new Promise(f=>setTimeout(f,20));
  }
  assert.equal(observed,true,'two independently blocked backend PIDs');
 }finally{await blocker.query('COMMIT');blocker.release()}
 const pair=await pairPromise;
 assert.equal(pair.filter(x=>x.duplicate).length,1);
 await inject(event(2,'checkout.session.async_payment_succeeded',{id:session().id}));
 assert.deepEqual(await counts(),{events:2,orders:1,messages:1});
 const valid={email:'nobody@example.invalid',emailVerified:true,adultBuyer:true};
 const get=identity=>app.download({identity,sku:'synthetic',fileKey:'proof'});
 await assert.rejects(get({email:'nobody@example.invalid',emailVerified:false,adultBuyer:true}),/Verified adult buyer/);
 await assert.rejects(get({...valid,email:'not-the-buyer@example.invalid'}),/Purchase access required/);
 const proof=await get(valid);
 assert.equal(proof.headers['Cache-Control'],'private, no-store');
 let payload=''; for await(const piece of proof.stream)payload+=piece;
 assert.equal(payload,'synthetic protected file');
 canonicalRefund=false;
 await assert.rejects(inject(event(8,"charge.refunded",{id:pi().latest_charge.id,object:"charge",amount_refunded:900})),/confirmation pending/);
 assert.deepEqual(await counts(),{events:2,orders:1,messages:1});
 canonicalRefund=true;
 await inject(event(3,'charge.refunded',{id:pi().latest_charge.id,object:'charge',payment_intent:'pi_wrongSnapshotIgnored'}));
 await assert.rejects(get(valid),/Purchase access required/);
 let sendCalls=0;
 const tx=async()=>{sendCalls++;return {accepted:true};};
 const dispatch=sendMessage=>dispatchOne({pool,sendMessage,portalUrl:'https://example.invalid/private'});
 assert.deepEqual(await dispatch(tx),{suppressed:true});assert.equal(sendCalls,0);
 assert.deepEqual(await dispatch(tx),{accepted:true});
 part=2;
 await inject(event(4,'checkout.session.completed',{id:session().id}));
 let observedRace=false;
 const result=await dispatch(async m=>{
   assert.match(m.subject,/ready/);
   await inject(event(5,'charge.refunded',{id:pi().latest_charge.id,object:'charge',payment_intent:'pi_wrongSnapshotIgnored'}));
   assert.equal((await q("SELECT status FROM lgu_fulfillment.orders WHERE session_id=$1",[session().id])).rows[0].status,'held');
   observedRace=true;return {accepted:true};
 });
 assert.equal(observedRace,true);assert.deepEqual(result,{manualReview:true});
 assert.deepEqual((await q("SELECT sent_at IS NULL AS not_sent, failed_at IS NOT NULL AS review FROM lgu_fulfillment.outbox WHERE session_id=$1 AND message_type='download_ready'",[session().id])).rows,[{not_sent:true,review:true}]);
 assert.deepEqual(await dispatch(tx),{accepted:true});
 part=3;await inject(event(6,'checkout.session.completed',{id:session().id}));
 let beforeProvider=false;
 pool.query=async(sql,args)=>{if(sql.startsWith('SELECT 1 FROM lgu_fulfillment.orders'))await inject(event(7,'charge.refunded',{id:pi().latest_charge.id,object:'charge',payment_intent:'pi_wrongSnapshotIgnored'}));return q(sql,args);};
 const suppressed=await dispatch(async()=>{beforeProvider=true;return {accepted:true};});
 assert.equal(beforeProvider,false);assert.deepEqual(suppressed,{suppressed:true});
 pool.query=q;
 part=4;await inject(event(9,'checkout.session.completed',{id:session().id}));
 const dispute=event(10,'charge.dispute.created',{id:'dp_Fixture',object:'dispute'});
 await assert.rejects(inject(dispute),/confirmation pending/);
 canonicalDispute=true;await inject(dispute);
 assert.equal((await q("SELECT status FROM lgu_fulfillment.orders WHERE session_id=$1",[session().id])).rows[0].status,'held');
 console.log('PASS: Two independent PostgreSQL backend PIDs waited simultaneously; purchase file access gated and revoked; stale refund/dispute snapshots rejected and canonical provider hold applied; actual Stripe SDK raw signing/tamper, disposable PostgreSQL duplicate/no extra grant+outbox, refund-before-claim suppression; hold during mocked acceptance goes to manual review without success settlement.');
}finally{await pool.end();}
