import {createScopedPgQuery} from './lityfied-pg';
import {createStudioService,studioUnavailable} from './lityfied-studio-http.mjs';
let cached:ReturnType<typeof createStudioService>|null=null;
let cacheKey:string|null=null;
function service(){
 const adultUrl=process.env.LITYFIED_ADULT_DATABASE_URL,studioUrl=process.env.LITYFIED_STUDIO_DATABASE_URL,pepper=process.env.LITYFIED_ADULT_AUTH_PEPPER;
 if(process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS!=='true'||process.env.ENABLE_LITYFIED_HOSTED_STUDIO!=='true'||!adultUrl||!studioUrl||!pepper||Buffer.byteLength(pepper)<32)return null;
 try{
  // The staged SQL explicitly references the same approved adult schema, but a
  // different restricted login. Refuse ambiguous provider/database mappings.
  const adult=new URL(adultUrl),studio=new URL(studioUrl);
  if(adult.hostname!==studio.hostname||adult.port!==studio.port||adult.pathname!==studio.pathname||decodeURIComponent(adult.username)===decodeURIComponent(studio.username))return null;
  const key=adultUrl+'\0'+studioUrl+'\0'+pepper;if(cached&&cacheKey===key)return cached;
  const adultQuery=createScopedPgQuery(adultUrl);
  cached=createStudioService({pepper,query:createScopedPgQuery(studioUrl),accountReady:async()=>((await adultQuery('SELECT lityfied_adult.ready() AS ready'))[0]?.ready===true)});cacheKey=key;return cached;
 }catch{return null;}
}
export async function adultStudioRoute(request:Request,action:string):Promise<Response>{
 return await service()?.handle(request,action)||studioUnavailable();
}
