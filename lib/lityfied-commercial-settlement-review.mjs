/** STAGED SANDBOX REVIEW ONLY. Never mount, provision prices, or activate live
 * billing from this file. A separate reviewed, approved future catalog and
 * actual provider verification are required; no legacy checkout is reused. */
const isCents=n=>Number.isSafeInteger(n)&&n>=0;
export function reviewSandboxSession({session,paymentIntent,lineItems,quote}){
 if(!quote||quote.status!=='written_scope_approved_fixture'||quote.mode!=='test'||quote.currency!=='usd'||quote.taxesReviewed!==true||!isCents(quote.subtotal)||!isCents(quote.tax)||quote.subtotal<1||!quote.priceId.startsWith('price_fixture_'))return 'unapproved';
 if(!session||session.livemode!==false||session.mode!=='payment'||session.id!==quote.sessionId||session.metadata?.integration!=='lityfied-commercial-review-v1'||session.metadata?.quote_id!==quote.id||session.client_reference_id!==quote.id)return 'unmatched';
 if(session.payment_status!=='paid'||session.status!=='complete'||paymentIntent?.status!=='succeeded')return 'pending';
 const expectedTotal=quote.subtotal+quote.tax;
 if(!paymentIntent||paymentIntent.livemode!==false||paymentIntent.id!==session.payment_intent||paymentIntent.id!==quote.paymentIntentId||paymentIntent.currency!=='usd'||paymentIntent.amount!==expectedTotal||paymentIntent.amount_received!==expectedTotal||session.currency!=='usd'||session.amount_subtotal!==quote.subtotal||session.amount_total!==expectedTotal||session.total_details?.amount_tax!==quote.tax||session.total_details?.amount_discount!==0||session.total_details?.amount_shipping!==0)return 'amount_mismatch';
 if(!Array.isArray(lineItems)||lineItems.length!==1)return 'catalog_mismatch';
 const item=lineItems[0];if(item.price?.id!==quote.priceId||item.price?.livemode!==false||item.price?.currency!=='usd'||item.price?.unit_amount!==quote.subtotal||item.quantity!==1||item.amount_subtotal!==quote.subtotal||item.amount_total!==expectedTotal||item.currency!=='usd')return 'catalog_mismatch';
 return 'eligible_for_review_record';
}
export function makeReviewHandler({stripe,webhookSecret,approvedQuotes,retrieveSession,recordVerified}){
 if(!stripe||typeof webhookSecret!=='string'||!webhookSecret.startsWith('whsec_fixture_')||!(approvedQuotes instanceof Map)||typeof retrieveSession!=='function'||typeof recordVerified!=='function')throw Error('unconfigured fixture');
 return async function handle(raw,signature){
  if(typeof raw!=='string'||Buffer.byteLength(raw)>65536||typeof signature!=='string')return [400,'invalid_request'];
  let e;try{e=stripe.webhooks.constructEvent(raw,signature,webhookSecret);}catch{return[400,'invalid_signature'];}
  if(e.livemode!==false||typeof e.id!=='string'||!e.id.startsWith('evt_fixture_'))return[400,'test_only'];
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(e.type))return[200,'ignored'];
  const sessionId=e.data?.object?.id;
  if(typeof sessionId!=='string'||!sessionId.startsWith('cs_test_fixture_'))return[400,'invalid_fixture_session'];
  const quote=approvedQuotes.get(sessionId);if(!quote)return[200,'unmatched'];
  try{
   // Canonical session, payment intent and full line-item readback; never trust
   // amount or paid state from the event object or an incoming quote body.
   const canonical=await retrieveSession(sessionId);const decision=reviewSandboxSession({...canonical,quote});
   if(decision!=='eligible_for_review_record')return [200,decision];
   return [200,await recordVerified({eventId:e.id,sessionId,quote})];
  }catch{return [503,'retry_review'];}
 };
}
