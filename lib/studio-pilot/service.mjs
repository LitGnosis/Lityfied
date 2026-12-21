import {quote,agencyCredit} from '../../public/studio-pilot/pricing.mjs';
export function enabled(env){
  return env.STUDIO_PILOT==='sandbox' && /^sk_test_.+/.test(env.STUDIO_TEST_KEY||'') &&
    !!env.STUDIO_TEST_DATABASE && !!env.STUDIO_TEST_WEBHOOK &&
    /^https:\/\/[a-z0-9.-]+$/.test(env.STUDIO_TEST_ORIGIN||'');
}
export function checkout(order,origin){
  const q=quote(order.plan,order.terms);
  const price_data={currency:'usd',unit_amount:q.now,product_data:{name:'Sandbox • '+q.name},tax_behavior:'exclusive'};
  if(q.recurring)price_data.recurring={interval:'month'};
  const metadata={pilot:'studio-v1',order:order.id};
  return {
    mode:q.recurring?'subscription':'payment',metadata,
    ...(q.recurring?{subscription_data:{metadata}}:{}),
    line_items:[{price_data,quantity:1}],automatic_tax:{enabled:true},
    success_url:origin+'/studio-pilot/workspace.html',
    cancel_url:origin+'/studio-pilot/brief.html'
  };
}
export function receipt(order,session){
  const q=quote(order.plan,order.terms);
  if(session.livemode!==false||session.metadata?.pilot!=='studio-v1'||session.metadata.order!==order.id||
    session.id!==order.session_id||session.currency!=='usd'||session.amount_subtotal!==q.now||
    session.mode!==(q.recurring?'subscription':'payment')||session.payment_status!=='paid')throw Error('Unverified');
  return {paid:q.now,balance:q.balance,credit:order.partner?agencyCredit(q.now):0};
}
