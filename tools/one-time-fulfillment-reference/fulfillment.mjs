/** Additive integration module; Node 20+, injected existing Stripe SDK, PostgreSQL pool and auth.
 * Never expose /download without an authenticated, verified adult buyer identity.
 * This implementation intentionally supports one-time, one-line-item digital offers only.
 * Existing $47 subscription and $297 Vault are not enrolled by default. */
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import {Readable} from 'node:stream';
const schema='lgu_fulfillment';
const CHECKOUT=new Set(['checkout.session.completed','checkout.session.async_payment_succeeded']);
const HOLD=new Set(['charge.refunded','charge.dispute.created']);
const strid=x=>typeof x==='string'?x:x?.id;
const sameId=(id,prefix)=>typeof id==='string'&&id.startsWith(prefix)&&id.length<=200&&/^[A-Za-z0-9]+$/.test(id.slice(prefix.length));
const email=x=>typeof x==='string'?x.trim().toLowerCase():'';
const fail=(status,message)=>Object.assign(new Error(message),{status});
export function validatePurchase(session,items,catalog,live){
 if(typeof live!=='boolean'||session?.object!=='checkout.session'||!sameId(session.id,live?'cs_live_':'cs_test_')||session.livemode!==live||session.status!=='complete'||session.mode!=='payment'||session.payment_status!=='paid')return null;
 if(!Array.isArray(items?.data) || items.has_more!==false || items.data.length!==1)return null;
 const item=items.data[0], price=item.price, cfg=catalog[strid(price)];
 if(!cfg || !cfg.enabled || item.quantity!==1 || price?.type!=='one_time' || !session.payment_link || strid(session.payment_link)!==cfg.paymentLink)return null;
 if(!Number.isSafeInteger(cfg.amountMinor)||cfg.amountMinor<=0||price.currency!==cfg.currency||price.unit_amount!==cfg.amountMinor||item.amount_subtotal!==cfg.amountMinor||item.amount_discount!==0||session.currency!==cfg.currency||!Number.isSafeInteger(session.amount_total)||session.amount_total<cfg.amountMinor)return null;
 const buyer=email(session.customer_details?.email);
 if(!buyer || buyer.length>320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer)||!sameId(strid(session.payment_intent),'pi_'))return null;
 return {sessionId:session.id, paymentIntent:strid(session.payment_intent), buyer, sku:cfg.sku, currency:cfg.currency, amount:session.amount_total};
}
export function verifyEvent(stripe,raw,signature,secret,live){
 if(!Buffer.isBuffer(raw)||raw.length>1024*1024||!signature||!secret)throw fail(400,'Invalid webhook');
 let e;try{e=stripe.webhooks.constructEvent(raw,signature,secret,300)}catch{throw fail(400,'Invalid webhook signature')}
 if(e?.object!=='event'||e.livemode!==live||e.account!=null||e.context!=null)throw fail(400,'Wrong account or mode');
 if(!sameId(e.id,'evt_'))throw fail(400,'Invalid event');return e;
}
async function tx(pool,fn){const c=await pool.connect();try{await c.query('BEGIN');const v=await fn(c);await c.query('COMMIT');return v}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}
async function lock(c,pi){await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[pi])}
async function mark(c,e){return (await c.query(`INSERT INTO ${schema}.events(event_id,event_type) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING event_id`,[e.id,e.type])).rowCount===1}
export function createFulfillment({stripe,pool,webhookSecret,catalog,live=false,privateRoot,readPrivateAsset,enabled=false}){
 if(!stripe||!pool||!webhookSecret||(!privateRoot&&typeof readPrivateAsset!=='function')||!catalog)throw new Error('Missing fulfillment configuration');
 if(live && !enabled)throw new Error('Live fulfillment is disabled pending release gate');
 async function handle(raw,signature){
  const e=verifyEvent(stripe,raw,signature,webhookSecret,live);
  if(!CHECKOUT.has(e.type)&&!HOLD.has(e.type))return {ignored:true};
  if(CHECKOUT.has(e.type)){
   const claimed= e.data?.object?.id;
   if(!sameId(claimed,live?'cs_live_':'cs_test_'))throw fail(400,'Wrong checkout identity');
   const s=await stripe.checkout.sessions.retrieve(claimed);
   if(s?.id!==claimed)throw fail(503,'Checkout identity mismatch');
   const items=await stripe.checkout.sessions.listLineItems(s.id,{limit:2});
   const p=validatePurchase(s,items,catalog,live);
   if(!p)return {ignored:true}; // Unknown offers, existing subscriptions, delayed unpaid sessions are not enrolled.
   const pi=await stripe.paymentIntents.retrieve(p.paymentIntent,{expand:['latest_charge']});
   const charge=pi.latest_charge;
   if(pi?.object!=='payment_intent'||pi.id!==p.paymentIntent||pi.status!=='succeeded'||pi.livemode!==live||pi.currency!==p.currency||pi.amount_received!==p.amount||charge?.object!=='charge'||!sameId(charge.id,'ch_')||charge.livemode!==live||strid(charge.payment_intent)!==pi.id||charge.currency!==p.currency||charge.amount!==p.amount||charge.amount_captured!==p.amount||charge.paid!==true||charge.captured!==true||typeof charge.refunded!=='boolean'||typeof charge.disputed!=='boolean'||!Number.isSafeInteger(charge.amount_refunded)||charge.amount_refunded<0||charge.amount_refunded>p.amount)throw fail(503,'Payment confirmation pending');
   return tx(pool,async c=>{await lock(c,p.paymentIntent);if(!await mark(c,e))return {duplicate:true};
    const hold=(await c.query(`SELECT 1 FROM ${schema}.holds WHERE payment_intent=$1`,[p.paymentIntent])).rowCount>0;
    const blocked=hold||charge.refunded||charge.disputed||charge.amount_refunded>0;
    const inserted=await c.query(`INSERT INTO ${schema}.orders(session_id,payment_intent,buyer_email,sku,currency,amount_minor,status) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(session_id) DO NOTHING RETURNING session_id`,[p.sessionId,p.paymentIntent,p.buyer,p.sku,p.currency,p.amount,blocked?'held':'granted']);
    if(inserted.rowCount)await c.query(`INSERT INTO ${schema}.outbox(session_id,message_type) VALUES($1,$2) ON CONFLICT DO NOTHING`,[p.sessionId,blocked?'payment_hold':'download_ready']);
    return {accepted:true};
   });
  }
  // Holds precede or follow a checkout event safely. Partial refunds/disputes need manual review.
  const obj=e.data?.object;
  const type=e.type==='charge.refunded'?'charge':'dispute';
  const prefix=type==='charge'?'ch_':'dp_';
  if(obj?.object!==type||!sameId(obj.id,prefix))throw fail(400,'Wrong payment update identity');
  let chargeId=obj.id;
  if(type==='dispute'){
   const dispute=await stripe.disputes.retrieve(obj.id);
   if(dispute?.object!=='dispute'||dispute.id!==obj.id||dispute.livemode!==live||
      !sameId(strid(dispute.charge),'ch_'))throw fail(503,'Dispute confirmation pending');
   chargeId=strid(dispute.charge);
  }
  const charge=await stripe.charges.retrieve(chargeId);
  const pi=strid(charge?.payment_intent);
  if(charge?.object!=='charge'||charge.id!==chargeId||charge.livemode!==live||!sameId(pi,'pi_')||
     (type==='charge'?(!Number.isSafeInteger(charge.amount_refunded)||charge.amount_refunded<=0):charge.disputed!==true))
   throw fail(503,'Payment update confirmation pending');
  return tx(pool,async c=>{await lock(c,pi);if(!await mark(c,e))return {duplicate:true};
   await c.query(`INSERT INTO ${schema}.holds(payment_intent,reason) VALUES($1,$2) ON CONFLICT DO NOTHING`,[pi,e.type]);
   const r=await c.query(`UPDATE ${schema}.orders SET status='held' WHERE payment_intent=$1 RETURNING session_id`,[pi]);
   for(const row of r.rows)await c.query(`INSERT INTO ${schema}.outbox(session_id,message_type) VALUES($1,'payment_hold') ON CONFLICT DO NOTHING`,[row.session_id]);
   return {accepted:true};
  });
 }
 async function download({identity,sku,fileKey}){
  // identity MUST come from trusted server-side auth middleware, never query/body/headers supplied by buyer.
  if(!identity?.emailVerified || !identity?.adultBuyer || !email(identity.email))throw fail(401,'Verified adult buyer account required');
  const cfg=Object.values(catalog).find(c=>c.sku===sku&&c.enabled);
  if(!cfg||!cfg.files||typeof cfg.files!=='object'||Array.isArray(cfg.files)||typeof fileKey!=='string'||!Object.hasOwn(cfg.files,fileKey)||typeof cfg.files[fileKey]!=='string'||!cfg.files[fileKey])throw fail(404,'File not found');
  const found=await pool.query(`SELECT 1 FROM ${schema}.orders WHERE buyer_email=$1 AND sku=$2 AND status='granted' LIMIT 1`,[email(identity.email),sku]);
  if(!found.rowCount)throw fail(403,'Purchase access required');
  if(typeof readPrivateAsset==='function'){
   const a=await readPrivateAsset({buyer:email(identity.email),sku,fileKey});
   if(!a||!Buffer.isBuffer(a.bytes)||a.bytes.length<5||a.bytes.length>1048576||
    a.bytes.subarray(0,5).toString('ascii')!=='%PDF-'||typeof a.filename!=='string'||
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}\.pdf$/.test(a.filename))throw fail(404,'File not found');
   return {stream:Readable.from([a.bytes]),headers:{'Cache-Control':'private, no-store','Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${a.filename}"`,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}};
  }
  const root=await realpath(privateRoot), target=await realpath(path.resolve(root,cfg.files[fileKey]));
  if(!target.startsWith(root+path.sep)||!(await stat(target)).isFile())throw fail(404,'File not found');
  return {stream:createReadStream(target),headers:{'Cache-Control':'private, no-store','Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="${path.basename(target).replace(/[^a-zA-Z0-9._-]/g,'_')}"`,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}};
 }
 return {handle,download};
}
/** One existing worker invocation. No new scheduler. No automatic resend after uncertain delivery.
 * sendMessage must return {accepted:true} only after a provider accepts the message.
 * Stale claims and failures require owner review before reset; never reset blindly. */
export async function dispatchOne({pool,sendMessage,portalUrl}){
 const portal=new URL(portalUrl);if(portal.protocol!=='https:'||portal.username||portal.password)throw new Error('HTTPS portal required');
 const row=await tx(pool,async c=>{
  const q=await c.query(`SELECT o.id,o.message_type,o.session_id,p.buyer_email,p.sku,p.status FROM ${schema}.outbox o JOIN ${schema}.orders p USING(session_id) WHERE o.sent_at IS NULL AND o.claimed_at IS NULL AND o.failed_at IS NULL AND o.suppressed_at IS NULL ORDER BY o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`);
  if(!q.rowCount)return null;const r=q.rows[0];
  if((r.message_type==='download_ready'&&r.status!=='granted')||(r.message_type==='payment_hold'&&r.status!=='held')){await c.query(`UPDATE ${schema}.outbox SET suppressed_at=now() WHERE id=$1`,[r.id]);return {suppressed:true}}
  await c.query(`UPDATE ${schema}.outbox SET claimed_at=now() WHERE id=$1`,[r.id]);return r;
 });if(!row||row.suppressed)return row||{empty:true};
 const ready=row.message_type==='download_ready';
 const expected=ready?'granted':'held';
 // Recheck authoritative access just before dispatch. Provider acceptance cannot
 // be made atomic with an external refund; recheck again during settlement.
 const pre=await pool.query(`SELECT 1 FROM ${schema}.orders WHERE session_id=$1 AND status=$2`,[row.session_id,expected]);
 if(!pre.rowCount){await pool.query(`UPDATE ${schema}.outbox SET suppressed_at=now() WHERE id=$1 AND sent_at IS NULL`,[row.id]);return {suppressed:true};}
 try{
  const receipt=await sendMessage({idempotencyKey:`lgu-fulfillment-${row.id}`,to:row.buyer_email,subject:ready?'Your digital purchase is ready':'Update on your digital purchase',text:ready?`Thank you for your purchase. Sign in using your verified purchase email to access your files: ${portal.href}\nIf you need help, use the support contact on the official site.`:`Your purchase is under review following a payment update. Access may be temporarily unavailable. Please contact support through ${portal.href} for assistance.`});
  if(receipt?.accepted!==true)throw new Error('Delivery unconfirmed');
  const settled=await pool.query(`UPDATE ${schema}.outbox o SET sent_at=now()
   FROM ${schema}.orders p WHERE o.id=$1 AND o.session_id=p.session_id AND o.sent_at IS NULL AND p.status=$2 RETURNING o.id`,[row.id,expected]);
  if(!settled.rowCount){
   // Acceptance raced with a hold. The email may already have been accepted;
   // never resend. Its generic portal URL still requires current entitlement.
   await pool.query(`UPDATE ${schema}.outbox SET failed_at=now() WHERE id=$1 AND sent_at IS NULL`,[row.id]);
   return {manualReview:true};
  }
  return {accepted:true};
 }catch{await pool.query(`UPDATE ${schema}.outbox SET failed_at=now() WHERE id=$1`,[row.id]);return {manualReview:true}} // Do not expose buyer, secrets, provider error or message content in logs.
}