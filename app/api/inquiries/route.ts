import { neon } from '@neondatabase/serverless';
import { ORIGIN, MAX_BYTES, acknowledgmentChoice, normalize, fingerprint, readLimited } from './policy';
export const runtime='nodejs';
function result(status:number,code:string){return Response.json({status:code},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
function config(){
 const url=process.env.LITYFIED_INQUIRY_DATABASE_URL,key=process.env.LITYFIED_INQUIRY_DEDUP_SECRET;
 if(process.env.ENABLE_LITYFIED_INQUIRIES!=='true'||!url||!key||key.length<32)return null;
 return {url,key};
}
const acknowledgmentEnabled=()=>process.env.ENABLE_LITYFIED_INQUIRY_ACK==='true';
export function GET(){const active=!!config();return Response.json({enabled:active,...(active&&acknowledgmentEnabled()?{acknowledgmentAvailable:true}:{})},{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
export async function POST(req:Request){
 const cfg=config();
 if(!cfg)return result(503,'inquiry_unavailable');
 const {url,key}=cfg;
 if(req.headers.get('origin')!==ORIGIN||req.headers.get('sec-fetch-site')!=='same-origin')return result(403,'origin_not_allowed');
 if(req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')return result(415,'json_required');
 if(Number(req.headers.get('content-length')??0)>MAX_BYTES)return result(413,'request_too_large');
 const raw=await readLimited(req),item=normalize(raw);if(!item)return result(400,'invalid_inquiry');
 const ack=acknowledgmentChoice(raw,item.email);if(!ack)return result(400,'invalid_inquiry');
 if(ack.requested&&!acknowledgmentEnabled())return result(409,'acknowledgment_unavailable');
 try{
  const sql=neon(url);
  const digest=fingerprint(key,item);
  const rows=ack.requested
   ?await sql`SELECT lityfied_intake.submit_with_ack(${digest},${item.kind},${item.email},${item.organization},${item.country},${item.details},${true},${ack.locale}) AS acceptance`
   :await sql`SELECT lityfied_intake.submit(${digest},${item.kind},${item.email},${item.organization},${item.country},${item.details}) AS acceptance`;
  if(rows[0]?.acceptance==='full')return result(429,'try_later');
  if(rows[0]?.acceptance!=='received'&&rows[0]?.acceptance!=='duplicate')return result(503,'inquiry_unavailable');
  return result(202,'received_for_review');
 }catch{return result(503,'inquiry_unavailable');}
}
