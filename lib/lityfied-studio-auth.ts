import {adultRoleReady} from './lityfied-adult-db-policy.mjs';
import {createScopedPgQuery,sameDatabaseDistinctRoles} from './lityfied-pg';
import {createStudioService,studioUnavailable} from './lityfied-studio-http.mjs';
let cached:ReturnType<typeof createStudioService>|null=null;
let cacheKey:string|null=null;
function service(){
 const adultUrl=process.env.LITYFIED_ADULT_DATABASE_URL,studioUrl=process.env.LITYFIED_STUDIO_DATABASE_URL,pepper=process.env.LITYFIED_ADULT_AUTH_PEPPER;
 if(process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS!=='true'||process.env.ENABLE_LITYFIED_HOSTED_STUDIO!=='true'||!adultUrl||!studioUrl||!pepper||Buffer.byteLength(pepper)<32)return null;
 try{
  // The staged SQL explicitly references the same approved adult schema, but a
  // different restricted login. Refuse ambiguous provider/database mappings.
  if(!sameDatabaseDistinctRoles(adultUrl,studioUrl))return null;
  const reviewEnabled=process.env.ENABLE_LITYFIED_STUDIO_REVIEW==='true';
  const key=adultUrl+'\0'+studioUrl+'\0'+pepper+'\0'+reviewEnabled;if(cached&&cacheKey===key)return cached;
  const adultQuery=createScopedPgQuery(adultUrl);
  cached=createStudioService({pepper,reviewEnabled,query:createScopedPgQuery(studioUrl),accountReady:()=>adultRoleReady(adultQuery)});cacheKey=key;return cached;
 }catch{return null;}
}
// Separate operator release gate: never advertise merely because database flags exist.
// Constructing the lazy service validates configuration without issuing a query.
export function studioDraftUiAdvertised():boolean{
 return process.env.ENABLE_LITYFIED_STUDIO_DRAFT_UI==='true'&&service()!==null;
}
export async function adultStudioRoute(request:Request,action:string):Promise<Response>{
 return await service()?.handle(request,action)||studioUnavailable();
}
