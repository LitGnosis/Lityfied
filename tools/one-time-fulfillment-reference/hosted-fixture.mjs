import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
const deps=process.env.LGU_TEST_DEPS||resolve('tools/one-time-fulfillment-reference/.hosted-deps');
const require=createRequire(join(deps,'package.json'));
const Stripe=require('stripe'), {Pool}=require('pg');
const {default:Postgres}=await import(pathToFileURL(require.resolve('embedded-postgres')).href);
const mod=process.env.LGU_TEST_MODULE||resolve('tools/one-time-fulfillment-reference/fulfillment.mjs');
const actualHash=createHash('sha256').update(await readFile(mod)).digest('hex');
assert.equal(actualHash,'d3806385bc3902b6cd353523e882f66099f3a5482baef4e6a1d9214e5a1c691c','Approved fixture module hash mismatch');
const {createFulfillment,dispatchOne}=await import(pathToFileURL(mod).href);
// All objects below are invented, not imported from provider logs.
const price={id:'price_SandboxFixture',type:'one_time',currency:'usd',unit_amount:100};
const enabledLink={id:'plink_SandboxFixture'};
const session={id:'cs_test_SandboxFixture',object:'checkout.session',livemode:false,mode:'payment',status:'complete',payment_status:'paid',amount_total:100,currency:'usd',payment_link:enabledLink.id,payment_intent:'pi_SandboxFixture',customer_details:{email:'qa-lityfied@example.com'}};
const lineItems={has_more:false,data:[{price,quantity:1,amount_subtotal:100,amount_discount:0}]};
const before={id:'ch_SandboxFixture',object:'charge',livemode:false,payment_intent:session.payment_intent,currency:'usd',amount:100,amount_captured:100,paid:true,captured:true,refunded:false,disputed:false,amount_refunded:0};
const pi={id:session.payment_intent,livemode:false,object:'payment_intent',status:'succeeded',currency:'usd',amount_received:100,latest_charge:before};
const chargeAfter={...before,refunded:true,amount_refunded:100};
const checkoutEvent={id:'evt_SandboxCheckout',object:'event',type:'checkout.session.completed',livemode:false,data:{object:{id:session.id}}};
const refundEvent={id:'evt_SandboxRefund',object:'event',type:'charge.refunded',livemode:false,data:{object:{id:before.id,object:'charge'}}};
const secret='whsec_'+randomBytes(32).toString('hex'), sdk=new Stripe('sk_test_local_signer_only_never_network');
const exact=(data,id)=>{assert.equal(data.id,id);return data};
const adapter={
 webhooks:sdk.webhooks,
 checkout:{sessions:{retrieve:async id=>exact(session,id),listLineItems:async id=>{assert.equal(id,session.id);return lineItems}}},
 paymentIntents:{retrieve:async id=>exact(pi,id)},
 charges:{retrieve:async id=>exact(chargeAfter,id)}
};
const dir=await mkdtemp(join(tmpdir(),'lgu-no-network-pg-'));
const assetDir=join(dir,'private');await mkdir(assetDir,{mode:0o700});
const asset='SYNTHETIC ARTIFACT. NOT A COMMERCIAL FILE.\n';await writeFile(join(assetDir,'test-download.txt'),asset,{mode:0o600});
const user='agent',port=55476,password=randomBytes(18).toString('hex'), database='lgu_fulfillment_hybrid';
const pg=new Postgres({databaseDir:join(dir,'cluster'),user,password,port,persistent:false,autoRehydrateSymlinks:true,postgresFlags:['-c','listen_addresses=127.0.0.1','-c','unix_socket_directories=','-c','shared_buffers=16MB','-c','max_connections=12'],onLog:x=>{if(/FATAL|PANIC/i.test(x))console.error(x.replaceAll(password,'[fixture]'))},onError:e=>console.error('DB init:',String(e).replaceAll(password,'[fixture]').split('\n')[0])});
let pool,local,started=false;
try {
 await pg.initialise();await pg.start();started=true;await pg.createDatabase(database);
 pool=new Pool({host:'127.0.0.1',port,database,user,password,max:6});
 assert.deepEqual((await pool.query("SELECT current_database() AS db, inet_server_addr()::text AS addr,to_regnamespace('lgu_fulfillment') IS NULL AS fresh")).rows[0],{db:database,addr:'127.0.0.1/32',fresh:true});
 await pool.query("-- Additive migration. Apply ONLY to a reviewed isolated test database first.\n-- Run under a dedicated migration role; runtime role needs restricted table permissions.\nBEGIN;\nCREATE SCHEMA IF NOT EXISTS lgu_fulfillment;\nCREATE TABLE IF NOT EXISTS lgu_fulfillment.events (\n event_id text PRIMARY KEY, event_type text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE TABLE IF NOT EXISTS lgu_fulfillment.holds (\n payment_intent text PRIMARY KEY, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE TABLE IF NOT EXISTS lgu_fulfillment.orders (\n session_id text PRIMARY KEY, payment_intent text UNIQUE NOT NULL, buyer_email text NOT NULL,\n sku text NOT NULL, currency text NOT NULL, amount_minor bigint NOT NULL CHECK (amount_minor >= 0),\n status text NOT NULL CHECK(status IN ('granted','held')),\n created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE INDEX IF NOT EXISTS lgu_orders_buyer ON lgu_fulfillment.orders (buyer_email,sku,status);\nCREATE TABLE IF NOT EXISTS lgu_fulfillment.outbox (\n id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n session_id text NOT NULL REFERENCES lgu_fulfillment.orders(session_id),\n message_type text NOT NULL CHECK(message_type IN ('download_ready','payment_hold')),\n created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz,\n UNIQUE(session_id,message_type)\n);\nCOMMIT;\n-- No data-destructive down migration. To roll back, disable routes/webhook, retain records privately.\n-- Do not grant schema/table access to anonymous, public-site or reviewer roles.\n-- Additive delivery state migration (run once under migration role, safe to repeat).\nBEGIN;\nALTER TABLE lgu_fulfillment.outbox ADD COLUMN IF NOT EXISTS claimed_at timestamptz;\nALTER TABLE lgu_fulfillment.outbox ADD COLUMN IF NOT EXISTS failed_at timestamptz;\nALTER TABLE lgu_fulfillment.outbox ADD COLUMN IF NOT EXISTS suppressed_at timestamptz;\nCOMMIT;");
 const cfg={[price.id]:{enabled:true,sku:'sandbox-only-fixture',paymentLink:enabledLink.id,amountMinor:100,currency:'usd',files:{proof:'test-download.txt'}}};
 const f=createFulfillment({stripe:adapter,pool,webhookSecret:secret,catalog:cfg,live:false,privateRoot:assetDir});
 const token=()=>randomBytes(32).toString('hex');
 const buyer=token(),unverified=token(),other=token();
 const identities=new Map([[buyer,{email:session.customer_details.email,emailVerified:true,adultBuyer:true}],[unverified,{email:session.customer_details.email,emailVerified:false,adultBuyer:true}],[other,{email:'different@example.invalid',emailVerified:true,adultBuyer:true}]]);
 local=createServer(async (req,res)=>{
   try{
    if(req.method==='POST'&&req.url==='/sandbox/webhook'){
     const chunks=[];for await(const b of req)chunks.push(b);
     const r=await f.handle(Buffer.concat(chunks),req.headers['stripe-signature']);
     res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(r));return;
    }
    if(req.method==='GET'&&req.url==='/sandbox/download'){
     const identity=identities.get((req.headers.authorization||'').replace(/^Bearer /,''));
     const {headers,stream}=await f.download({identity,sku:'sandbox-only-fixture',fileKey:'proof'});
     res.writeHead(200,headers);stream.pipe(res);return;
    }
    res.writeHead(404).end();
   }catch(e){res.writeHead(e.status||500).end();}
 });
 await new Promise((ok,fail)=>local.listen(0,'127.0.0.1',ok).once('error',fail));
 const base='http://127.0.0.1:'+local.address().port;
 const hook=(e,tamper=false)=>{const p=JSON.stringify(e);const sig=sdk.webhooks.generateTestHeaderString({payload:p,secret});return fetch(base+'/sandbox/webhook',{method:'POST',headers:{'Stripe-Signature':sig},body:p+(tamper?' ':'')})};
 const get=(t)=>fetch(base+'/sandbox/download',{headers:t?{Authorization:'Bearer '+t}:{}});
 assert.equal((await get(buyer)).status,403);
 assert.equal((await hook(checkoutEvent,true)).status,400);
 const duplicate=await Promise.all([hook(checkoutEvent),hook(checkoutEvent)]);
 assert.ok(duplicate.every(r=>r.ok));const bodies=await Promise.all(duplicate.map(r=>r.json()));
 assert.equal(bodies.filter(x=>x.duplicate).length,1);
 assert.deepEqual((await pool.query("SELECT (SELECT COUNT(*)::int FROM lgu_fulfillment.orders) orders,(SELECT COUNT(*)::int FROM lgu_fulfillment.outbox) outbox")).rows[0],{orders:1,outbox:1});
 assert.equal((await get()).status,401);assert.equal((await get(unverified)).status,401);assert.equal((await get(other)).status,403);
 const yes=await get(buyer);assert.equal(yes.status,200);assert.equal(yes.headers.get('cache-control'),'private, no-store');assert.equal(await yes.text(),asset);
 const receipts=[];const sender=async msg=>{receipts.push(msg);return {accepted:true}};
 assert.deepEqual(await dispatchOne({pool,sendMessage:sender,portalUrl:'https://example.invalid/sandbox-portal'}),{accepted:true});
 assert.deepEqual(await dispatchOne({pool,sendMessage:sender,portalUrl:'https://example.invalid/sandbox-portal'}),{empty:true});assert.equal(receipts.length,1);assert.equal(receipts[0].to,session.customer_details.email);
 assert.equal((await hook(refundEvent)).status,200);assert.equal((await get(buyer)).status,403);
 assert.deepEqual(await (await hook(refundEvent)).json(),{duplicate:true});
 assert.deepEqual((await pool.query("SELECT status FROM lgu_fulfillment.orders")).rows,[{status:'held'}]);
 console.log('PASS: isolated hosted HTTP application exercised against disposable Postgres and fixture Stripe SDK signing.');
} finally {
 if(local){local.closeAllConnections(); await new Promise(ok=>local.close(ok));}if(pool)await pool.end();if(started)await pg.stop();await rm(dir,{recursive:true,force:true});
}

// No public webhook, download, customer assets, secrets, database, or email API.
const proof=Object.freeze({result:'pass',suite:'pr74-sandbox-hosted-fixture',source:'f09887b05295513eb4da471900511a35089edffd',moduleSha256:actualHash,checks:['signed-raw-webhook','concurrent-duplicate-suppression','verified-buyer-access','wrong-buyer-denial','private-no-store-download','receipt-outbox-once','refund-revocation'],fixtureOnly:true,providerNetwork:false,productionBindings:false});
if(process.argv.includes('--verify-only'))console.log(JSON.stringify(proof));
else createServer((req,res)=>{
 const ok=req.method==='GET' && (req.url==='/healthz'||req.url==='/');
 res.writeHead(ok?200:404,{'Content-Type':'application/json','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}).end(ok?JSON.stringify(proof):JSON.stringify({error:'not found'}));
}).listen(Number(process.env.PORT||10000),'0.0.0.0');
