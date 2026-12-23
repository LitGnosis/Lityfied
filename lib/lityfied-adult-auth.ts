import { createScopedPgQuery } from './lityfied-pg';
import { createAdultAccountService, adultUnavailable } from './lityfied-adult-account.mjs';
export type AdultPrincipal = {accountId:string;role:'player'|'client'|'owner'};
let cached:ReturnType<typeof createAdultAccountService>|null=null;
let cacheKey:string|null=null;
function service(){
 const url=process.env.LITYFIED_ADULT_DATABASE_URL,pepper=process.env.LITYFIED_ADULT_AUTH_PEPPER;
 if(process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS!=='true'||!url||!pepper||pepper.length<32)return null;
 try{const key=url+'\0'+pepper;if(cached&&cacheKey===key)return cached;cached=createAdultAccountService({pepper,query:createScopedPgQuery(url)});cacheKey=key;return cached;}catch{return null;}
}
export async function authorizeAdult(request:Request):Promise<AdultPrincipal|null>{
 try{const account=await service()?.identity(request);return account as AdultPrincipal||null;}catch{return null;}
}
export async function adultAccountRoute(request:Request,action:string):Promise<Response>{
 return await service()?.handle(request,action)||adultUnavailable();
}
