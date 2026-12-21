import {clients,reply} from '../../../../lib/studio-pilot/db.mjs';
import {receipt} from '../../../../lib/studio-pilot/service.mjs';
export async function POST(req){
 const c=clients();
 if(!c)return reply({},404);
 let event;
 try{
   event=c.stripe.webhooks.constructEvent(await req.text(),req.headers.get('stripe-signature'),process.env.STUDIO_TEST_WEBHOOK);
 }catch{return reply({},400)}
 const obj=event.data.object;
 if(event.livemode!==false||!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)||
   obj.metadata?.pilot!=='studio-v1'||obj.payment_status!=='paid')return reply({ignored:true});
 const [order]=await c.sql`select * from studio_qa where session_id=${obj.id}`;
 if(!order)return reply({},409);
 if(order.paid!==null)return reply({duplicate:true});
 const session=await c.stripe.checkout.sessions.retrieve(obj.id);
 const {paid,balance,credit}=receipt(order,session);
 await c.sql`update studio_qa set paid=${paid},balance=${balance},credit=${credit},event_id=${event.id},stage='script'
   where id=${order.id} and paid is null`;
 return reply({ok:true});
}
