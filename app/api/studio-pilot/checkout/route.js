import {clients,lookup,reply} from '../../../../lib/studio-pilot/db.mjs';
import {checkout} from '../../../../lib/studio-pilot/service.mjs';
export async function POST(req){
 const c=clients();
 if(!c)return reply({},404);
 const order=await lookup(req,c);
 if(!order)return reply({},403);
 if(order.paid!==null)return reply({},409);
 const session=order.session_id?await c.stripe.checkout.sessions.retrieve(order.session_id):
   await c.stripe.checkout.sessions.create(checkout(order,c.origin),{idempotencyKey:'studio-qa-'+order.id});
 if(session.livemode!==false||session.status!=='open'||!session.url)return reply({},409);
 const rows=await c.sql`update studio_qa set session_id=${session.id} where id=${order.id}
   and (session_id is null or session_id=${session.id}) and paid is null returning id`;
 return rows.length?reply({url:session.url}):reply({},409);
}
