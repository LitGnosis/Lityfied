import {Pool} from 'pg';
import {createHash} from 'node:crypto';
type Rows=Record<string,unknown>[];
type Query=(statement:string,args?:readonly unknown[])=>Promise<Rows>;
const pools=new Map<string,Pool>();
type Scope={host:string;port:number;database:string;user:string;password:string;role:string;tenant:string|null};
/** Reject all connection-string parameter overrides except one verify-full flag.
 * node-postgres otherwise permits ?host, ?port, ?user and ?password to replace
 * the apparent URL authority. A shared Supabase pooler also uses tenant-in-user.
 */
export function parseScopedPgUrl(raw:string):Scope{
 const config=new URL(raw);
 if(!['postgresql:','postgres:'].includes(config.protocol)||!config.hostname||!config.username||!config.password||config.hash)throw Error('unconfigured database');
 const params=[...config.searchParams.entries()];
 if(params.length>1||params.some(([k,v])=>k!=='sslmode'||v!=='verify-full'))throw Error('unsupported connection-string parameter');
 const host=config.hostname.toLowerCase().replace(/^\[(.+)\]$/,'$1'),port=Number(config.port||5432),database=decodeURIComponent(config.pathname.slice(1)),user=decodeURIComponent(config.username),password=decodeURIComponent(config.password);
 if(!Number.isInteger(port)||port<1||port>65535||! /^[A-Za-z_][A-Za-z0-9_.-]{0,126}$/.test(database)||! /^[A-Za-z_][A-Za-z0-9_.-]{0,126}$/.test(user)||!password||host.includes('%'))throw Error('invalid database scope');
 let role=user,tenant:string|null=null;
 if(host.endsWith('.pooler.supabase.com')){
  // The free IPv4 session pooler supports custom LOGIN roles as role.project-ref.
  // Reject transaction-pooler mode and malformed or ambiguous tenant identities.
  const match=user.match(/^([a-z_][a-z0-9_]{0,62})\.([a-z0-9]{15,40})$/);
  if(port!==5432||!match)throw Error('invalid Supabase session scope');
  role=match[1];tenant=match[2];
 }
 return {host,port,database,user,password,role,tenant};
}
export function sameDatabaseDistinctRoles(a:string,b:string):boolean{
 try{const x=parseScopedPgUrl(a),y=parseScopedPgUrl(b);return x.host===y.host&&x.port===y.port&&x.database===y.database&&x.tenant===y.tenant&&x.role!==y.role;}catch{return false;}
}
function scopedPool(databaseUrl:string):Pool{
 const config=parseScopedPgUrl(databaseUrl);
 const ca=process.env.LITYFIED_POSTGRES_CA_PEM;
 if(ca&&(!ca.includes('-----BEGIN CERTIFICATE-----')||ca.length>32768))throw Error('invalid CA configuration');
 const key=createHash('sha256').update(JSON.stringify(config)+'\0'+(ca||'')).digest('hex');
 let pool=pools.get(key);
 if(!pool){
  if(pools.size>=6)throw Error('database pool limit');
  // Explicit fields, no URL parser or environment override of host/user/password.
  pool=new Pool({host:config.host,port:config.port,database:config.database,user:config.user,password:config.password,ssl:{rejectUnauthorized:true,...(ca?{ca}:{})},max:2,idleTimeoutMillis:10000,connectionTimeoutMillis:5000,statement_timeout:5000,query_timeout:7000,allowExitOnIdle:true});
  pool.on('error',()=>{});pools.set(key,pool);
 }
 return pool;
}
export function createScopedPgQuery(databaseUrl:string):Query{
 const pool=scopedPool(databaseUrl);return async(statement,args=[])=>{const r=await pool.query(statement,[...args]);return r.rows;};
}
/** Private operator preflight only. Use the identical verified TLS adapter and
 * pinned physical connection, and server-enforce read-only transaction mode.
 * No credential, hostname, certificate or raw provider error is exposed.
 */
export async function withScopedPgReadOnly<T>(databaseUrl:string,inspect:(query:Query)=>Promise<T>):Promise<T>{
 const pool=scopedPool(databaseUrl);const client=await pool.connect();let begun=false,invalid=false;
 try{
  const stream=(client as unknown as {connection?:{stream?:{encrypted?:boolean;authorized?:boolean;authorizationError?:unknown}}}).connection?.stream;
  if(stream?.encrypted!==true||stream.authorized!==true||stream.authorizationError)throw Error('verified TLS required');
  await client.query('BEGIN READ ONLY');begun=true;
  const q:Query=async(statement,args=[])=> (await client.query(statement,[...args])).rows;
  const mode=await q('SHOW transaction_read_only');
  if(mode[0]?.transaction_read_only!=='on')throw Error('read-only transaction unavailable');
  const backend=await q('SELECT ssl AS backend_tls FROM pg_catalog.pg_stat_ssl WHERE pid=pg_catalog.pg_backend_pid()');
  if(backend[0]?.backend_tls!==true)throw Error('backend TLS required');
  return await inspect(q);
 }catch(error){invalid=true;throw error;}finally{
  if(begun)try{await client.query('ROLLBACK');}catch{invalid=true;}
  client.release(invalid);
 }
}
