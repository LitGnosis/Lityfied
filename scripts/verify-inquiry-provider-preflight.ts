// Operator-only, no flags or record mutations. Private approved database only.
import {parseScopedPgUrl,withScopedPgReadOnly} from '../lib/lityfied-pg';
import {inquiryRoleReady} from '../lib/lityfied-inquiry-db-policy.mjs';
type Result={ready:boolean;stage:string};
export async function runInquiryProviderPreflight(env:Record<string,string|undefined>=process.env):Promise<Result>{
 if(env.LITYFIED_INQUIRY_PREFLIGHT_CONFIRMED!=='YES')return {ready:false,stage:'operator_confirmation_missing'};
 if(env.ENABLE_LITYFIED_INQUIRIES==='true')return {ready:false,stage:'refused_active_inquiry_flags'};
 const url=env.LITYFIED_INQUIRY_DATABASE_URL,key=env.LITYFIED_INQUIRY_DEDUP_SECRET;
 if(!url||!key||Buffer.byteLength(key)<32)return {ready:false,stage:'required_configuration_missing'};
 let stage='verified_tls_readonly';
 try{
  const scope=parseScopedPgUrl(url);
  return await withScopedPgReadOnly(url,async query=>{
   const actor=(await query('SELECT current_user::text AS role,current_database() AS db'))[0];
   if(actor?.role!==scope.role||actor?.db!==scope.database)return {ready:false,stage:'role_or_database_mismatch'};
   stage='inquiry_least_privilege_policy';
   if(!await inquiryRoleReady(query,env.ENABLE_LITYFIED_INQUIRY_ACK==='true'))return {ready:false,stage};
   return {ready:true,stage:'provider_readiness_passed'};
  });
 }catch{return {ready:false,stage};}
}
if(process.argv[1]?.endsWith('verify-inquiry-provider-preflight.ts'))void runInquiryProviderPreflight().then(r=>{console.log(JSON.stringify(r));if(!r.ready)process.exitCode=2;});
