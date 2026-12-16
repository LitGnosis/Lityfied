import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
const Stripe=createRequire(import.meta.url)(process.env.STRIPE_TEST_MODULE||'stripe');
import {createFulfillment} from './fulfillment.mjs';
import {createPrivatePdfReader} from './private-pdf-reader.mjs';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
if(!process.env.DECK_PDF_FIXTURE_DIR) throw Error('Set DECK_PDF_FIXTURE_DIR to authorized private PDF copies');
const db=new PGlite(), sdk=new Stripe('sk_test_offline_fixture_no_network'),secret='whsec_local_fixture';
try{
 await db.exec("-- Additive migration. Apply ONLY to a reviewed isolated test database first.\n-- Run under a dedicated migration role; runtime role needs restricted table permissions.\nBEGIN;\nCREATE SCHEMA IF NOT EXISTS lgu_fulfillment;\nCREATE TABLE IF NOT EXISTS lgu_fulfillment.events (\n event_id text PRIMARY KEY, event_type text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE TABLE IF NOT EXISTS lgu_fulfillment.holds (\n payment_intent text PRIMARY KEY, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE TABLE IF NOT EXISTS lgu_fulfillment.orders (\n session_id text PRIMARY KEY, payment_intent text UNIQUE NOT NULL, buyer_email text NOT NULL,\n sku text NOT NULL, currency text NOT NULL, amount_minor bigint NOT NULL CHECK (amount_minor >= 0),\n status text NOT NULL CHECK(status IN ('granted','held')),\n created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE INDEX IF NOT EXISTS lgu_orders_buyer ON lgu_fulfillment.orders (buyer_email,sku,status);\nCREATE TABLE IF NOT EXISTS lgu_fulfillment.outbox (\n id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n session_id text NOT NULL REFERENCES lgu_fulfillment.orders(session_id),\n message_type text NOT NULL CHECK(message_type IN ('download_ready','payment_hold')),\n created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz,\n UNIQUE(session_id,message_type)\n);\nCOMMIT;\n-- No data-destructive down migration. To roll back, disable routes/webhook, retain records privately.\n-- Do not grant schema/table access to anonymous, public-site or reviewer roles.\n-- Additive delivery state migration (run once under migration role, safe to repeat).\nBEGIN;\nALTER TABLE lgu_fulfillment.outbox ADD COLUMN IF NOT EXISTS claimed_at timestamptz;\nALTER TABLE lgu_fulfillment.outbox ADD COLUMN IF NOT EXISTS failed_at timestamptz;\nALTER TABLE lgu_fulfillment.outbox ADD COLUMN IF NOT EXISTS suppressed_at timestamptz;\nCOMMIT;");
 await db.exec(await readFile(new URL('./private-pdf-storage-staged.sql',import.meta.url),'utf8'));
 const q=async(...a)=>{const r=await db.query(...a);return {rows:r.rows,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query:q,connect:async()=>({query:q,release(){}})};
 for(const [sku,amount,n,expected] of [['IB54',1499,34402,'e37453438a5e0bc783fb525f4a79303c7abd8550b88b7c4d21c57775d0341d62'],['SO60',1999,74341,'b6948012f3562677d42dc35d16e494daeb88ba72dccc11e801ccec9072504c60']]){
  const buyer=sku.toLowerCase()+'@example.invalid',price='price_'+sku,link='plink_'+sku,pi='pi_'+sku,ch='ch_'+sku,id='cs_test_'+sku;
  const identity={adultBuyer:true,emailVerified:true,email:buyer};let refunded=false;
  const charge=()=>({object:'charge',id:ch,livemode:false,paid:true,captured:true,disputed:false,refunded,amount_refunded:refunded?amount:0,payment_intent:pi,currency:'usd',amount,amount_captured:amount});
  const stripe={webhooks:sdk.webhooks,charges:{retrieve:async()=>charge()},paymentIntents:{retrieve:async()=>({object:'payment_intent',id:pi,livemode:false,status:'succeeded',currency:'usd',amount_received:amount,latest_charge:charge()})},checkout:{sessions:{retrieve:async()=>({object:'checkout.session',id,livemode:false,status:'complete',mode:'payment',payment_status:'paid',amount_total:amount,currency:'usd',payment_intent:pi,payment_link:link,customer_details:{email:buyer}}),listLineItems:async()=>({has_more:false,data:[{price:{id:price,type:'one_time',currency:'usd',unit_amount:amount},quantity:1,amount_subtotal:amount,amount_discount:0}]})}}};
  const bytes=await readFile(resolve(process.env.DECK_PDF_FIXTURE_DIR,sku+'-home-print-sheets.pdf'));
  await q("INSERT INTO lgu_fulfillment.private_pdf_assets VALUES($1,'print',$2,$3)",[sku,sku+'-home-print-sheets.pdf',bytes]);
  const reader=createPrivatePdfReader(pool);
  assert.equal(await reader({buyer,sku,fileKey:'print'}),null);
  const app=createFulfillment({stripe,pool,webhookSecret:secret,catalog:{[price]:{enabled:true,sku,amountMinor:amount,currency:'usd',paymentLink:link,files:{print:sku+'-home-print-sheets.pdf'}}},readPrivateAsset:reader,live:false});
  const send=async(type,seq,data)=>{const payload=JSON.stringify({object:'event',id:'evt_'+sku+seq,type,livemode:false,data:{object:data}});return app.handle(Buffer.from(payload),sdk.webhooks.generateTestHeaderString({payload,secret}));};
  const download=(i=identity)=>app.download({identity:i,sku,fileKey:'print'});
  await assert.rejects(download({email:buyer}),e=>e.status===401);
  await assert.rejects(download(),e=>e.status===403);
  assert.deepEqual(await send('checkout.session.completed',1,{id}),{accepted:true});
  assert.deepEqual(await send('checkout.session.completed',1,{id}),{duplicate:true});
  await assert.rejects(download({...identity,email:'other@example.invalid'}),e=>e.status===403);
  const {stream,headers}=await download();const digest=createHash('sha256');let count=0;for await(const chunk of stream){digest.update(chunk);count+=chunk.length;}
  assert.equal(digest.digest('hex'),expected);assert.equal(count,n);assert.equal(headers['Cache-Control'],'private, no-store');assert.equal(headers['Content-Type'],'application/pdf');
  refunded=true;await send('charge.refunded',2,{id:ch,object:'charge'});
  await assert.rejects(download(),e=>e.status===403);
  assert.equal(await reader({buyer,sku,fileKey:'print'}),null);
  console.log(sku+' PASS: signed fake payment through exact handler + PostgreSQL, actual PDF streamed with matching size and digest, wrong identity and post-refund denied');
 }
}finally{await db.close();}
