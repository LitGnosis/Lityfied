import { Pool } from 'pg';
import { createHash } from 'node:crypto';
type Rows=Record<string,unknown>[];
const pools=new Map<string,Pool>();
// Only operator-provisioned server-side URLs. Require TLS certificate validation,
// and reject connection-string SSL overrides so a permissive mode cannot silently
// supersede the verified TLS requirement. No connection secrets in logs/responses.
export function createScopedPgQuery(databaseUrl:string):(statement:string,args?:readonly unknown[])=>Promise<Rows>{
 const config=new URL(databaseUrl);
 if(!['postgresql:','postgres:'].includes(config.protocol)||!config.hostname||!config.username||!config.password||!config.pathname||config.pathname==='/')throw Error('unconfigured database');
 for(const name of ['ssl','sslcert','sslkey','sslrootcert','sslnegotiation','uselibpqcompat'])if(config.searchParams.has(name))throw Error('unsupported TLS override');
 const mode=config.searchParams.get('sslmode');if(mode!==null&&mode!=='verify-full')throw Error('verified TLS required');
 config.searchParams.delete('sslmode');
 // Optional PEM trust anchor must be independently verified by operator.
 const ca=process.env.LITYFIED_POSTGRES_CA_PEM;
 if(ca&&(!ca.includes('-----BEGIN CERTIFICATE-----')||ca.length>32768))throw Error('invalid CA configuration');
 const key=createHash('sha256').update(config.href+'\0'+(ca||'')).digest('hex');
 let pool=pools.get(key);
 if(!pool){
   if(pools.size>=6)throw Error('database pool limit');
   pool=new Pool({connectionString:config.href,ssl:{rejectUnauthorized:true,...(ca?{ca}:{})},max:2,idleTimeoutMillis:10000,connectionTimeoutMillis:5000,statement_timeout:5000,query_timeout:7000,allowExitOnIdle:true});
   pool.on('error',()=>{});pools.set(key,pool);
 }
 return async(statement,args=[])=>{const r=await pool!.query(statement,[...args]);return r.rows;};
}
