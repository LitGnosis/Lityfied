import {adultRoleReady} from './lityfied-adult-db-policy.mjs';
import { createScopedPgQuery } from './lityfied-pg';
import { studioDraftUiAdvertised } from './lityfied-studio-auth';
import { createAdultAccountService, adultUnavailable } from './lityfied-adult-account.mjs';
export type AdultPrincipal = {accountId:string;role:'player'|'client'|'owner'};
let cached:{service:ReturnType<typeof createAdultAccountService>;ready:()=>Promise<boolean>}|null=null;
let cacheKey:string|null=null;
function service(){
 const url=process.env.LITYFIED_ADULT_DATABASE_URL,pepper=process.env.LITYFIED_ADULT_AUTH_PEPPER;
 if(process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS!=='true'||!url||!pepper||pepper.length<32)return null;
 try{const key=url+'\0'+pepper;if(cached&&cacheKey===key)return cached;const query=createScopedPgQuery(url);cached={service:createAdultAccountService({pepper,query,studioDraftUiAdvertised}),ready:()=>adultRoleReady(query)};cacheKey=key;return cached;}catch{return null;}
}
export async function authorizeAdult(request:Request):Promise<AdultPrincipal|null>{
 try{const active=service();if(!active||!await active.ready())return null;const account=await active.service.identity(request);return account as AdultPrincipal||null;}catch{return null;}
}
export async function adultAccountRoute(request:Request,action:string):Promise<Response>{
 try{const active=service();if(!active||!await active.ready())return adultUnavailable();return await active.service.handle(request,action);}catch{return adultUnavailable();}
}
