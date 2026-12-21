import {clients,lookup,reply} from '../../../../lib/studio-pilot/db.mjs';
import {quote} from '../../../../public/studio-pilot/pricing.mjs';
export async function POST(req){
 const c=clients();
 if(!c)return reply({},404);
 const row=await lookup(req,c);
 if(!row)return reply({},403);
 const body=await req.json().catch(()=>null);
 if(body?.action==='revise'){
   const note=typeof body.note==='string'?body.note.trim():'';
   if(!note||note.length>500)return reply({},422);
   const changed=await c.sql`update studio_qa set revision=${note}
    where id=${row.id} and paid is not null and stage=${body.stage} and stage<>'delivered' and revision is null returning id`;
   return changed.length?reply({requested:true}):reply({},409);
 }
 return reply({quote:quote(row.plan,row.terms),stage:row.stage,paid:row.paid,requested:!!row.revision});
}
