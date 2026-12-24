/** Local fixture: real Stripe SDK signature verification + actual PGlite SQL and
 * adult workspace HTTP boundary. No Stripe account, provider calls or charges. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import Stripe from 'stripe';
import {makeReviewHandler} from '../lib/lityfied-commercial-settlement-review.mjs';
import {createAdultAccountService,adultInviteDigest,adultOwnerMfaEnvelope,adultTotpCode} from '../lib/lityfied-adult-account.mjs';

test('signed commercial fixture creates exactly one private workspace and order, even after failure and replay', async t=>{
 const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
 const db=new PGlite();
 let server;
 try{
  for(const file of ['lityfied-adult-accounts.sql','lityfied-commercial-order-workspace-fixture.sql'])
   await db.exec(await fs.readFile(new URL('../ops/'+file,import.meta.url),'utf8'));
  await db.exec(`CREATE ROLE commercial_review_fixture LOGIN; CREATE ROLE adult_review_fixture LOGIN; CREATE ROLE unrelated_review_fixture LOGIN;
    GRANT USAGE ON SCHEMA lityfied_commercial_fixture TO commercial_review_fixture;
    GRANT EXECUTE ON FUNCTION lityfied_commercial_fixture.record_verified(text,text,text,text,text,integer,integer) TO commercial_review_fixture;
    GRANT USAGE ON SCHEMA lityfied_adult TO adult_review_fixture;
    GRANT EXECUTE ON FUNCTION lityfied_adult.ready(),lityfied_adult.begin_activation(text,text,text),lityfied_adult.claim_invite(text,text,text,text),lityfied_adult.begin_login(text,text,text),lityfied_adult.finish_login(text,text,text,bigint),lityfied_adult.identity(text),lityfied_adult.revoke(text),lityfied_adult.list_deals(text),lityfied_adult.read_deal(text,uuid),lityfied_adult.list_clients(text),lityfied_adult.open_deal(text,uuid,text),lityfied_adult.advance(text,uuid,text,text) TO adult_review_fixture;`);
  let queue=Promise.resolve();
  const inRole=(role,job)=>{const p=queue.then(async()=>{
   await db.exec('SET SESSION AUTHORIZATION '+role);
   try{return await job();}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;');}
  });queue=p.catch(()=>{});return p;};

  const pepper=randomBytes(48).toString('base64url'),mfa=randomBytes(20),fixture={};
  const origin='https://lityfied.com';
  const service=createAdultAccountService({origin,pepper,query:async(s,a)=>inRole('adult_review_fixture',async()=>(await db.query(s,a)).rows)});
  for(const [name,role] of [['a','client'],['b','client'],['owner','owner'],['player','player']]){
   const invite=randomBytes(32).toString('base64url'),email=name+'@example.test',password='Synthetic-fixture-'+name+'-only';
   await db.query("INSERT INTO lityfied_adult.invites(digest,email,role,mfa_envelope,expires_at) VALUES($1,$2,$3,$4,now()+interval '1 day')",[adultInviteDigest(invite),email,role,role==='owner'?adultOwnerMfaEnvelope(mfa,pepper):null]);
   fixture[name]={invite,email,password};
  }

  const stripe=new Stripe('sk_test_fixture_not_a_credential'),secret='whsec_fixture_'+randomBytes(24).toString('hex');
  const approvedQuotes=new Map(),canonical=new Map();
  const addQuote=async(name,client,owner,price=29700)=>{
   const quote={id:'quote_fixture_'+name,status:'written_scope_approved_fixture',mode:'test',currency:'usd',taxesReviewed:true,subtotal:price,tax:100,sessionId:'cs_test_fixture_'+name,paymentIntentId:'pi_fixture_'+name,priceId:'price_fixture_'+name};
   const state={session:{id:quote.sessionId,livemode:false,mode:'payment',metadata:{integration:'lityfied-commercial-review-v1',quote_id:quote.id},client_reference_id:quote.id,status:'complete',payment_status:'paid',payment_intent:quote.paymentIntentId,currency:'usd',amount_subtotal:quote.subtotal,amount_total:quote.subtotal+quote.tax,total_details:{amount_tax:quote.tax,amount_shipping:0,amount_discount:0}},paymentIntent:{id:quote.paymentIntentId,livemode:false,status:'succeeded',currency:'usd',amount:quote.subtotal+quote.tax,amount_received:quote.subtotal+quote.tax},lineItems:[{price:{id:quote.priceId,livemode:false,currency:'usd',unit_amount:quote.subtotal},quantity:1,amount_subtotal:quote.subtotal,amount_total:quote.subtotal+quote.tax,currency:'usd'}]};
   await db.query('INSERT INTO lityfied_commercial_fixture.approved_quotes(quote_id,session_id,intent_id,price_id,client_id,owner_id,project_title,subtotal_cents,tax_cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[quote.id,quote.sessionId,quote.paymentIntentId,quote.priceId,client,owner,'Synthetic project '+name,quote.subtotal,quote.tax]);
   approvedQuotes.set(quote.sessionId,quote);canonical.set(quote.sessionId,state);return quote;
  };
  const handler=makeReviewHandler({stripe,webhookSecret:secret,approvedQuotes,retrieveSession:async id=>structuredClone(canonical.get(id)),recordVerified:async ({eventId,sessionId,quote})=>inRole('commercial_review_fixture',async()=>{
    const r=await db.query('SELECT lityfied_commercial_fixture.record_verified($1,$2,$3,$4,$5,$6,$7) AS outcome',[eventId,sessionId,quote.id,quote.paymentIntentId,quote.priceId,quote.subtotal,quote.tax]);
    return r.rows[0].outcome;
  })});
  server=http.createServer(async (req,res)=>{
   try{
    const pieces=[];let size=0;for await(const c of req){size+=c.length;if(size>65536){res.writeHead(413);res.end();return;}pieces.push(c);}
    if(req.url==='/fixture/webhooks'){
     const [status,result]=await handler(Buffer.concat(pieces).toString(),req.headers['stripe-signature']);
     res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({result}));return;
    }
    if(!req.url.startsWith('/adult/api/account/')){res.writeHead(404);res.end();return;}
    const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join('; '):v);
    const request=new Request(origin+req.url,{method:req.method,headers,...(pieces.length?{body:Buffer.concat(pieces)}:{})});
    const response=await service.handle(request,req.url.split('?')[0].split('/').at(-1));
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
   }catch{res.writeHead(500);res.end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port,sessions={};
  const accountCall=async(name,action,status,body)=>{
   const headers={Origin:origin,'Sec-Fetch-Site':'same-origin',...(sessions[name]?{Cookie:sessions[name]}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})};
   const response=await fetch(base+'/adult/api/account/'+action,{method:body===undefined?'GET':'POST',headers,...(body!==undefined?{body:JSON.stringify(body)}:{})});
   assert.equal(response.status,status);assert.equal(response.headers.get('cache-control'),'no-store');
   const cookie=response.headers.get('set-cookie');
   if(cookie){assert.match(cookie,/; Path=\/adult; Secure; HttpOnly; SameSite=Strict;/);sessions[name]=cookie.split(';')[0];}
   return response.json();
  };
  for(const name of Object.keys(fixture)){
   await accountCall(name,'activate',200,{...fixture[name],adult:true});
   await accountCall(name,'login',200,{email:fixture[name].email,password:fixture[name].password,...(name==='owner'?{otp:adultTotpCode(mfa)}:{})});
  }
  const ids={};for(const name of Object.keys(fixture))ids[name]=(await accountCall(name,'me',200)).accountId;
  const qA=await addQuote('a',ids.a,ids.owner),qB=await addQuote('b',ids.b,ids.owner),qBad=await addQuote('player',ids.player,ids.owner);
  let seq=0;
  const pay=async(quote,outcome,status=200,{evt='evt_fixture_'+(++seq),type='checkout.session.completed',live=false,signing=secret}={})=>{
   const body=JSON.stringify({id:evt,type,livemode:live,data:{object:{id:quote.sessionId,payment_status:'paid',amount_total:100000000}}});
   const signature=stripe.webhooks.generateTestHeaderString({payload:body,secret:signing,timestamp:Math.floor(Date.now()/1000)});
   const response=await fetch(base+'/fixture/webhooks',{method:'POST',headers:{'stripe-signature':signature},body});
   assert.equal(response.status,status);assert.equal((await response.json()).result,outcome);
  };
  const count=async table=>(await db.query('SELECT count(*)::int AS n FROM '+table)).rows[0].n;
  const counts=async()=>Promise.all(['lityfied_commercial_fixture.orders','lityfied_adult.deals','lityfied_commercial_fixture.events'].map(count));

  await t.test('failed, live-mode, unmatched and unpaid events create nothing',async()=>{
   await pay(qA,'invalid_signature',400,{signing:'wrong'});
   await pay(qA,'test_only',400,{live:true});
   await pay({sessionId:'cs_test_fixture_unknown'},'unmatched');
   canonical.get(qA.sessionId).session.payment_status='unpaid';
   await pay(qA,'pending');canonical.get(qA.sessionId).session.payment_status='paid';
   canonical.get(qA.sessionId).paymentIntent.amount_received=1;
   await pay(qA,'amount_mismatch');canonical.get(qA.sessionId).paymentIntent.amount_received=qA.subtotal+qA.tax;
   await pay(qBad,'unapproved');
   assert.deepEqual(await counts(),[0,0,0]);
  });
  await t.test('transaction rollback at final event insert leaves no order or orphan workspace',async()=>{
   await db.exec(`CREATE FUNCTION lityfied_commercial_fixture.reject_fixture_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.event_id='evt_fixture_rollback' THEN RAISE EXCEPTION 'synthetic storage failure'; END IF; RETURN NEW; END $$;
   CREATE TRIGGER fail_fixture BEFORE INSERT ON lityfied_commercial_fixture.events FOR EACH ROW EXECUTE FUNCTION lityfied_commercial_fixture.reject_fixture_event();`);
   await pay(qA,'retry_review',503,{evt:'evt_fixture_rollback'});
   assert.deepEqual(await counts(),[0,0,0]);
   assert.equal(await count('lityfied_adult.events'),0);
   await db.exec('DROP TRIGGER fail_fixture ON lityfied_commercial_fixture.events; DROP FUNCTION lityfied_commercial_fixture.reject_fixture_event();');
  });
  let orderA;
  await t.test('retry + duplicate event and different event for same session create exactly one order and workspace',async()=>{
   await pay(qA,'verified_local_review_only',200,{evt:'evt_fixture_rollback'});
   await pay(qA,'duplicate_event',200,{evt:'evt_fixture_rollback'});
   await pay(qA,'duplicate_session',200,{evt:'evt_fixture_late_a',type:'checkout.session.async_payment_succeeded'});
   assert.deepEqual(await counts(),[1,1,2]);
   orderA=(await db.query('SELECT * FROM lityfied_commercial_fixture.orders')).rows[0];
   assert.equal(orderA.amount_cents,qA.subtotal+qA.tax);
   assert.equal(orderA.state,'verified_local_review_only');
  });
  let orderB;
  await t.test('cross-quote replay rejected; independent client quote creates exactly one separate workspace',async()=>{
   await pay(qB,'event_conflict',200,{evt:'evt_fixture_rollback'});
   assert.deepEqual(await counts(),[1,1,2]);
   // Concurrent HTTP retries are serialized by the QA connection; the SQL additionally locks each quote row.
   const eventA='evt_fixture_b_first',eventB='evt_fixture_b_second';
   const events=[eventA,eventB].map(evt=>{
    const body=JSON.stringify({id:evt,type:'checkout.session.completed',livemode:false,data:{object:{id:qB.sessionId}}});
    return fetch(base+'/fixture/webhooks',{method:'POST',headers:{'stripe-signature':stripe.webhooks.generateTestHeaderString({payload:body,secret})},body}).then(r=>r.json());
   });
   assert.deepEqual((await Promise.all(events)).map(x=>x.result).sort(),['duplicate_session','verified_local_review_only']);
   assert.deepEqual(await counts(),[2,2,4]);
   orderB=(await db.query('SELECT * FROM lityfied_commercial_fixture.orders WHERE quote_id=$1',[qB.id])).rows[0];
   assert.notEqual(orderA.workspace_id,orderB.workspace_id);
  });
  await t.test('actual adult account service grants only assigned private workspace and does not auto-start production',async()=>{
   const a=await accountCall('a','deals',200),b=await accountCall('b','deals',200);
   assert.equal(a.deals.length,1);assert.equal(a.deals[0].id,orderA.workspace_id);assert.equal(a.deals[0].state,'inquiry_received');
   assert.equal(b.deals.length,1);assert.equal(b.deals[0].id,orderB.workspace_id);
   await accountCall('b','deal?id='+orderA.workspace_id,404);await accountCall('a','deal?id='+orderB.workspace_id,404);
   await accountCall('b','advance',404,{id:orderA.workspace_id,expected:'inquiry_received',target:'proposal_ready'});
   await accountCall('a','advance',403,{id:orderA.workspace_id,expected:'inquiry_received',target:'in_production'});
   assert.equal((await accountCall('owner','deals',200)).deals.length,2);
   assert.equal((await accountCall('player','deals',200)).deals.length,0);
   await assert.rejects(inRole('commercial_review_fixture',()=>db.query('SELECT * FROM lityfied_adult.accounts')),/permission denied/);
   await assert.rejects(inRole('commercial_review_fixture',()=>db.query('SELECT * FROM lityfied_commercial_fixture.orders')),/permission denied/);
   await assert.rejects(inRole('adult_review_fixture',()=>db.query('SELECT * FROM lityfied_commercial_fixture.approved_quotes')),/permission denied/);
   await assert.rejects(inRole('unrelated_review_fixture',()=>db.query("SELECT lityfied_commercial_fixture.record_verified('evt_fixture_x','cs_test_fixture_x','quote_fixture_x','pi_fixture_x','price_fixture_x',1,0)")),/permission denied/);
  });
 }finally{
  if(server)await new Promise(r=>server.close(r));await db.close();
 }
});
