// Operator-only, no flags or mutations. Run on an authorized private host.
import {parseScopedPgUrl,sameDatabaseDistinctRoles,withScopedPgReadOnly} from '../lib/lityfied-pg';
import {adultRoleReady} from '../lib/lityfied-adult-db-policy.mjs';
import {createCloudSyncService} from '../lib/lityfied-cloud-sync-http.mjs';
type Result={ready:boolean;stage:string};
export async function runProviderPreflight(env:Record<string,string|undefined>=process.env):Promise<Result>{
 if(env.LITYFIED_PROVIDER_PREFLIGHT_CONFIRMED!=='YES')return {ready:false,stage:'operator_confirmation_missing'};
 const a=env.LITYFIED_ADULT_DATABASE_URL,b=env.LITYFIED_CLOUD_SYNC_DATABASE_URL,pepper=env.LITYFIED_ADULT_AUTH_PEPPER;
 if(!a||!b||!pepper||Buffer.byteLength(pepper)<32)return {ready:false,stage:'required_configuration_missing'};
 if(!sameDatabaseDistinctRoles(a,b))return {ready:false,stage:'database_scope_mismatch'};
 let stage='adult_verified_tls_readonly';
 try{
  const as=parseScopedPgUrl(a),bs=parseScopedPgUrl(b);
  return await withScopedPgReadOnly(a,async aq=>{
   const actor=(await aq('SELECT current_user::text AS role,current_database() AS db'))[0];
   if(actor?.role!==as.role||actor?.db!==as.database)return {ready:false,stage:'adult_role_or_database_mismatch'};
   stage='adult_least_privilege_policy';
   if(!await adultRoleReady(aq))return {ready:false,stage};
   stage='sync_verified_tls_readonly';
   return await withScopedPgReadOnly(b,async q=>{
    const actor=(await q("SELECT current_user::text AS role,current_database() AS db,NOT pg_catalog.has_database_privilege(current_user,current_database(),'CREATE') AS no_create"))[0];
    if(actor?.role!==bs.role||actor?.db!==bs.database||actor?.no_create!==true)return {ready:false,stage:'sync_role_or_database_mismatch'};
    stage='sync_least_privilege_registry';
    // Existing actual cloud readiness predicate, same server implementation,
    // pointed exclusively at read-only transactions; no identity/sessions read.
    const service=createCloudSyncService({query:q,pepper,accountReady:async()=>true});
    const res=await service.handle(new Request('https://lityfied.com/adult/api/cloud-sync/status'),'status');
    const j=await res.json();
    return res.status===200&&j.enabled===true&&j.status==='private_metadata_only'?{ready:true,stage:'provider_readiness_passed'}:{ready:false,stage};
   });
  });
 }catch{return {ready:false,stage};}
}
if(process.argv[1]?.endsWith('verify-adult-provider-preflight.ts')){
 void runProviderPreflight().then(result=>{
 // Strict result only. Never log errors, connection strings, usernames,
 // passwords, certificate, environment, customer records or DB identifiers.
 console.log(JSON.stringify(result));
 if(!result.ready)process.exitCode=2;
 });
}
