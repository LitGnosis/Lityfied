import {GET as inquiryStatus, POST as storeInquiry} from '../inquiries/route';
import {MAX_BYTES, ORIGIN, readLimited} from '../inquiries/policy';
import {studioBrief} from './policy';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const response=(data:unknown,status=200)=>Response.json(data,{
  status,headers:{'cache-control':'no-store','x-robots-tag':'noindex, nofollow'}
});

async function enabled() {
  // Independent opt-in for this portal. Existing forms are unaffected.
  if (process.env.ENABLE_LITYFIED_STUDIO_PORTAL !== 'true') return false;
  const available=await inquiryStatus();
  return (await available.json()).enabled === true;
}

export async function GET(){
  return response({enabled:await enabled()});
}

export async function POST(request:Request) {
  if (!await enabled()) return response({status:'intake_unavailable'},503);
  if (request.headers.get('origin') !== ORIGIN || request.headers.get('sec-fetch-site') !== 'same-origin')
    return response({status:'origin_not_allowed'},403);
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return response({status:'json_required'},415);
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES)
    return response({status:'request_too_large'},413);
  const input=studioBrief(await readLimited(request));
  if (!input) return response({status:'invalid_brief'},400);
  // Share the existing validation, queue, duplicate protection and capacity limits.
  // No acknowledgment is accepted or requested by this portal, even if enabled elsewhere.
  return storeInquiry(new Request(request.url,{
    method:'POST',headers:{'content-type':'application/json','origin':ORIGIN,'sec-fetch-site':'same-origin'},
    body:JSON.stringify(input)
  }));
}
