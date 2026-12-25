import {createScopedPgQuery} from './lityfied-pg';import {createCloudSyncService,cloudSyncUnavailable} from './lityfied-cloud-sync-http.mjs';
let cached:ReturnType<typeof createCloudSyncService>|null=null,key:string|null=null;
function service(){
 const adultUrl=process.env.LITYFIED_ADULT_DATABASE_URL,url=process.env.LITYFIED_CLOUD_SYNC_DATABASE_URL,pepper=process.env.LITYFIED_ADULT_AUTH_PEPPER;
 if(process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS!=='true'||process.env.ENABLE_LITYFIED_CLOUD_SYNC!=='true'||!adultUrl||!url||!pepper||Buffer.byteLength(pepper)<32)return null;
 try{const a=new URL(adultUrl),b=new URL(url);if(a.hostname!==b.hostname||a.port!==b.port||a.pathname!==b.pathname||decodeURIComponent(a.username)===decodeURIComponent(b.username))return null;
  const k=adultUrl+'\0'+url+'\0'+pepper;if(cached&&key===k)return cached;const account=createScopedPgQuery(adultUrl);cached=createCloudSyncService({query:createScopedPgQuery(url),pepper,accountReady:async()=>((await account('SELECT lityfied_adult.ready() AS ready'))[0]?.ready===true)});key=k;return cached;
 }catch{return null;}
}
export async function cloudSyncRoute(request:Request,action:string):Promise<Response>{return await service()?.handle(request,action)||cloudSyncUnavailable();}
