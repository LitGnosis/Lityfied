/* Private adult Studio metadata only. No uploads, media, publication or payments. */
import {createHmac} from 'node:crypto';
import {ADULT_COOKIE} from './lityfied-adult-account.mjs';
const TOKEN=/^[A-Za-z0-9_-]{43}$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORMATS=new Set(['film','animation','audio','game','written','other']);
const DRAFT_GETS=new Set(['drafts']),DRAFT_POSTS=new Set(['consent','save-draft']);
const REVIEW_GETS=new Set(['drafts','templates','submissions']),REVIEW_POSTS=new Set(['consent','save-draft','submit-review','moderate']);
const MAX_BODY=24576;
// Exact scoped SQL surface. The API login does not read or mutate any base table.
export const STUDIO_ROUTINES=Object.freeze([
 'lityfied_adult.identity(text)', 'lityfied_studio.set_consent(text,bigint,boolean)', 'lityfied_studio.browse_templates()',
 'lityfied_studio.save_draft(text,bigint,uuid,integer,uuid,uuid,text,text,text)', 'lityfied_studio.list_drafts(text)',
 'lityfied_studio.submit_review(text,bigint,uuid,integer,uuid,boolean,boolean,text,text,text)',
 'lityfied_studio.list_submissions(text)', 'lityfied_studio.moderate_submission(text,uuid,text,text)'
]);
export const STUDIO_DRAFT_ROUTINES=Object.freeze(STUDIO_ROUTINES.filter(name=>['lityfied_adult.identity(text)','lityfied_studio.set_consent(text,bigint,boolean)','lityfied_studio.save_draft(text,bigint,uuid,integer,uuid,uuid,text,text,text)','lityfied_studio.list_drafts(text)'].includes(name)));
// Verify exact EXECUTE grants, RLS and inability to reach the base tables, not merely
// that the provider accepts a connection. No catalog content or credential in result.
const readinessSql=routines=>`SELECT
 r.rolcanlogin AND NOT (r.rolsuper OR r.rolbypassrls OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication)
 AND NOT pg_catalog.has_database_privilege(current_user,current_database(),'CREATE')
 AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member=r.oid)
 AND pg_catalog.has_schema_privilege(current_user,'lityfied_adult','USAGE')
 AND pg_catalog.has_schema_privilege(current_user,'lityfied_studio','USAGE')
 AND NOT pg_catalog.has_schema_privilege(current_user,'lityfied_adult','CREATE')
 AND NOT pg_catalog.has_schema_privilege(current_user,'lityfied_studio','CREATE')
 AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_namespace n WHERE left(n.nspname,9)='lityfied_' AND n.nspname NOT IN ('lityfied_adult','lityfied_studio') AND pg_catalog.has_schema_privilege(current_user,n.oid,'USAGE,CREATE'))
 AND (SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname IN ('lityfied_adult','lityfied_studio') AND p.oid=ANY(ARRAY[${routines.map(f=>`pg_catalog.to_regprocedure('${f}')::oid`).join(',')}])
  AND p.prosecdef AND 'search_path=pg_catalog'=ANY(p.proconfig) AND pg_catalog.has_function_privilege(current_user,p.oid,'EXECUTE'))=${routines.length}
 AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE left(n.nspname,9)='lityfied_' AND NOT (p.oid=ANY(ARRAY[${routines.map(f=>`pg_catalog.to_regprocedure('${f}')::oid`).join(',')}])) AND pg_catalog.has_function_privilege(current_user,p.oid,'EXECUTE'))
 AND (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='lityfied_studio' AND c.relkind='r' AND c.relrowsecurity AND c.relname IN ('consent','drafts','submissions','templates'))=4
 AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='lityfied_studio' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity)
 AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy p JOIN pg_catalog.pg_class c ON c.oid=p.polrelid JOIN pg_catalog.pg_namespace n ON c.relnamespace=n.oid WHERE n.nspname='lityfied_studio')
 AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE left(n.nspname,9)='lityfied_' AND c.relkind IN ('r','p','v','m','f')
  AND (pg_catalog.has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR pg_catalog.has_any_column_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
 AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE left(n.nspname,9)='lityfied_' AND c.relkind='S' AND pg_catalog.has_sequence_privilege(current_user,c.oid,'USAGE,SELECT,UPDATE'))
 AS ready FROM pg_catalog.pg_roles r WHERE r.rolname=current_user`;
const reply=(status,value)=>Response.json(value,{status,headers:{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'Vary':'Cookie, Origin, Sec-Fetch-Site'}});
export const studioUnavailable=()=>reply(503,{enabled:false,status:'unavailable'});
const error=(status,value)=>reply(status,{status:value});
const field=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&Array.from(v.trim()).length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
// Private concept metadata is not a contact list, credentials, source link or journal.
// Obvious email/URL, payment identifier and credential markers are rejected; users
// must also avoid names, private records and child data. No claim of perfect PII detection.
const privatePlanningText=(v,max)=>text(v,max)&&!/(?:https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\b(?:password|api key|access token|secret key|bearer token)\s*[:=]|\b(?:\d[ -]?){13,19}\b)/i.test(v);
const gen=v=>Number.isSafeInteger(v)&&v>=0;
const rev=v=>Number.isInteger(v)&&v>=0&&v<=2147483647;
const uuid=v=>typeof v==='string'&&UUID.test(v);
const nullableUuid=v=>v===null||uuid(v);
function sessionDigest(request,pepper){
 const hits=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(ADULT_COOKIE+'='));
 if(hits.length!==1)return null;const token=hits[0].slice(ADULT_COOKIE.length+1);
 return TOKEN.test(token)?createHmac('sha256',pepper).update('adult-session-v1\0'+token).digest('hex'):null;
}
async function body(req){
 if(req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')return {invalid:'media'};
 if(req.headers.has('content-length')&&(!/^\d+$/.test(req.headers.get('content-length'))||Number(req.headers.get('content-length'))>MAX_BODY))return {invalid:'size'};
 const reader=req.body?.getReader();if(!reader)return {invalid:'body'};let size=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();return {invalid:'size'};}chunks.push(Buffer.from(value));}
  const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?{value:parsed}:{invalid:'body'};
 }catch{return {invalid:'body'};}finally{reader.releaseLock();}
}
const scalarKeys=['status','generation','id','revision'];
const draftKeys=['id','request_id','template_id','title','format','concept','revision'];
const submissionKeys=['id','draft_revision','title','format','concept','rights_reference','ai_disclosure','likeness_disclosure','state','review_note','submitted_at','reviewed_at'];
const templateKeys=['id','slug','title','summary','format','remix_permitted'];
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
const resultCodes=Object.freeze({ok:200,enabled:200,cleared:200,saved:200,duplicate:200,pending:201,approved_for_review:200,rejected:200,not_found:404,conflict:409,consent_required:403,rights_review_required:409,invalid:400,limit:429});
function response(result,action){
 if(!result||typeof result!=='object'||!Object.hasOwn(resultCodes,result.status))return studioUnavailable();
 const out=pick(result,scalarKeys);
 if(action==='drafts'&&result.status==='ok'){
  if(!Array.isArray(result.drafts)||!gen(result.generation)||typeof result.enabled!=='boolean')return studioUnavailable();
  out.enabled=result.enabled;out.drafts=result.drafts.map(d=>pick(d,draftKeys));
 }
 if(action==='submissions'&&result.status==='ok'){
  if(!Array.isArray(result.submissions))return studioUnavailable();out.submissions=result.submissions.map(s=>pick(s,submissionKeys));
 }
 return reply(resultCodes[result.status],out);
}
export function createStudioService({query,pepper,accountReady,reviewEnabled=false,origin='https://lityfied.com',clock=Date.now}){
 if(typeof query!=='function'||typeof accountReady!=='function'||typeof pepper!=='string'||Buffer.byteLength(pepper)<32)throw Error('unconfigured');
 const rows=async(sql,args=[])=>await query(sql,args),first=async(sql,args=[])=>((await rows(sql,args))[0]||{});
 let active=0,globalWindow=0,globalCalls=0;
 const windows=new Map(); // ephemeral HMAC digest only; no IP or persistent tracking
 function admit(digest,mutation){
  const now=clock(),minute=Math.floor(now/60000);
  if(minute!==globalWindow){globalWindow=minute;globalCalls=0;windows.clear();}
  if(globalCalls>=240||active>=6)return false;globalCalls++;
  if(!digest)return true;
  let slot=windows.get(digest);if(!slot){if(windows.size>=240)return false;slot={calls:0,writes:0};windows.set(digest,slot);}
  if(slot.calls>=60||(mutation&&slot.writes>=20))return false;
  slot.calls++;if(mutation)slot.writes++;return true;
 }
 const reviewed=reviewEnabled===true,privateGets=reviewed?REVIEW_GETS:DRAFT_GETS,posts=reviewed?REVIEW_POSTS:DRAFT_POSTS;
 const roleSql=readinessSql(reviewed?STUDIO_ROUTINES:STUDIO_DRAFT_ROUTINES);
 const ready=async()=>await accountReady()===true&&(await first(roleSql)).ready===true;
 async function handle(req,action){
  const status=req.method==='GET'&&action==='status',mutation=req.method==='POST';
  if(!status&&!((req.method==='GET'&&privateGets.has(action))||(mutation&&posts.has(action))))return error(404,'not_found');
  if(!status&&(req.headers.get('sec-fetch-site')!=='same-origin'||(mutation?req.headers.get('origin')!==origin:(req.headers.has('origin')&&req.headers.get('origin')!==origin))))return error(403,'origin_not_allowed');
  const digest=status?null:sessionDigest(req,pepper);if(!status&&!digest)return error(401,'unauthorized');
  if(!admit(digest,mutation))return error(429,'try_later');
  active++;try{
   if(!await ready())return studioUnavailable();
   if(status)return reply(200,{enabled:true,status:'private_metadata_only'});
   const principal=await first('SELECT * FROM lityfied_adult.identity($1)',[digest]);
   if(!uuid(principal.account_id)||!['player','client','owner'].includes(principal.role))return error(401,'unauthorized');
   if(action==='templates'){const records=await rows('SELECT * FROM lityfied_studio.browse_templates()');return reply(200,{templates:records.map(t=>pick(t,templateKeys))});}
   if(action==='drafts'||action==='submissions'){
    const sql=action==='drafts'?'SELECT lityfied_studio.list_drafts($1) AS result':'SELECT lityfied_studio.list_submissions($1) AS result';return response((await first(sql,[digest])).result,action);
   }
   if(action==='moderate'&&principal.role!=='owner')return error(404,'not_found');
   const parsed=await body(req);if(parsed.invalid)return error(parsed.invalid==='size'?413:parsed.invalid==='media'?415:400,'invalid_request');
   const b=parsed.value;let sql,args;
   if(action==='consent'&&field(b,['generation','enable'])&&gen(b.generation)&&typeof b.enable==='boolean'){
    sql='SELECT lityfied_studio.set_consent($1,$2::bigint,$3::boolean) AS result';args=[digest,b.generation,b.enable];
   }else if(action==='save-draft'&&field(b,['generation','draft','revision','request','template','title','format','concept'])&&gen(b.generation)&&nullableUuid(b.draft)&&rev(b.revision)&&uuid(b.request)&&nullableUuid(b.template)&&(reviewed||b.template===null)&&privatePlanningText(b.title,120)&&FORMATS.has(b.format)&&privatePlanningText(b.concept,2000)){
    sql='SELECT lityfied_studio.save_draft($1,$2::bigint,$3::uuid,$4::integer,$5::uuid,$6::uuid,$7,$8,$9) AS result';args=[digest,b.generation,b.draft,b.revision,b.request,b.template,b.title,b.format,b.concept];
   }else if(action==='submit-review'&&field(b,['generation','draft','revision','request','rightsAttested','reviewConsent','rightsReference','ai','likeness'])&&gen(b.generation)&&uuid(b.draft)&&rev(b.revision)&&b.revision>0&&uuid(b.request)&&b.rightsAttested===true&&b.reviewConsent===true&&text(b.rightsReference,500)&&['no','yes','unknown'].includes(b.ai)&&['none','consent_documented','unknown'].includes(b.likeness)){
    sql='SELECT lityfied_studio.submit_review($1,$2::bigint,$3::uuid,$4::integer,$5::uuid,$6::boolean,$7::boolean,$8,$9,$10) AS result';args=[digest,b.generation,b.draft,b.revision,b.request,b.rightsAttested,b.reviewConsent,b.rightsReference,b.ai,b.likeness];
   }else if(action==='moderate'&&field(b,['submission','decision','note'])&&uuid(b.submission)&&['approved_for_review','rejected'].includes(b.decision)&&text(b.note,500)){
    sql='SELECT lityfied_studio.moderate_submission($1,$2::uuid,$3,$4) AS result';args=[digest,b.submission,b.decision,b.note];
   }else return error(400,'invalid_request');
   return response((await first(sql,args)).result,action);
  }catch{return studioUnavailable();}finally{active--;}
 }
 return {handle};
}
