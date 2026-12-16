import {createHostedDeckQa} from './hosted-deck-qa-server.mjs';
import {seedDisposableDeckDb,buildQaDeckCatalog,createApprovedQaMailer} from './hosted-deck-qa-bootstrap.mjs';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
const hex=()=>randomBytes(24).toString('hex');
// Entry-point composer, intentionally not started on import. Instantiate only on isolated QA.
export async function startIsolatedDeckQa({env,Postgres,Pool,Stripe,sendOnce}){
 if(env.LGU_DECK_QA_MODE!=='isolated-sandbox'||!/^rk(?:cs)?_test_[A-Za-z0-9]+$/.test(env.LGU_QA_STRIPE_KEY||'')||
    !/^[0-9a-f]{64}$/.test(env.LGU_QA_AUTH_KEY_HEX||'')||env.LGU_QA_ADULT_OPERATOR_APPROVED!=='true'||
    typeof sendOnce!=='function')throw Error('QA startup gate closed');
 if(env.DATABASE_URL||env.STRIPE_SECRET_KEY)throw Error('Unexpected shared app environment');
 const port=Number(env.LGU_QA_LOOPBACK_PG_PORT||55460);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid private database port');
 const runtimePort=Number(env.PORT||10000);
 if(!Number.isInteger(runtimePort)||runtimePort<1024||runtimePort>65535||runtimePort===port)throw Error('Invalid listener port');
 const catalog=buildQaDeckCatalog(env),inbox=env.LGU_QA_MAILBOX, zone=env.LGU_QA_RENDER_ORIGIN, 
       dir=await mkdtemp(join(tmpdir(),'lgu-deck-qa-')), password=hex();
 const db=new Postgres({databaseDir:join(dir,'cluster'),user:'postgres',password,port,persistent:false,
   autoRehydrateSymlinks:true,postgresFlags:['-c','listen_addresses=127.0.0.1','-c','unix_socket_directories=','-c','shared_buffers=16MB','-c','max_connections=12'],
   onLog:()=>{},onError:()=>{}});
 let admin,pool,readerPool,server;
 const cleanup=async()=>{
  if(server?.listening){server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
  await Promise.allSettled([pool?.end(),readerPool?.end(),admin?.end()]);await db.stop().catch(()=>{});await rm(dir,{recursive:true,force:true});
 };
 try{
  await db.initialise();await db.start();
  const base={host:'127.0.0.1',port,database:'postgres',max:2,connectionTimeoutMillis:5000};
  admin=new Pool({...base,user:'postgres',password,max:1});const connection=await admin.connect();
  const app=hex(),reader=hex();
  try{
   await seedDisposableDeckDb({admin:connection,dir:env.LGU_QA_PRIVATE_PDF_DIR,
    baselineSql:await readFile(new URL('./hosted-deck-qa-baseline.sql',import.meta.url),'utf8'),
    privatePdfSql:await readFile(new URL('./private-pdf-storage-staged.sql',import.meta.url),'utf8')});
   // Generated hex is restricted to safe characters and never persisted or emitted.
   await connection.query("ALTER ROLE lgu_qa_app LOGIN PASSWORD '"+app+"'; ALTER ROLE lgu_qa_pdf LOGIN PASSWORD '"+reader+"';");
  }finally{connection.release();}
  await admin.end();admin=undefined;
  pool=new Pool({...base,user:'lgu_qa_app',password:app});readerPool=new Pool({...base,user:'lgu_qa_pdf',password:reader});
  pool.on('error',()=>{});readerPool.on('error',()=>{});
  const stripe=new Stripe(env.LGU_QA_STRIPE_KEY);
  server=await createHostedDeckQa({mode:env.LGU_DECK_QA_MODE,origin:zone,expectedAccount:env.LGU_QA_STRIPE_ACCOUNT,stripe,
   webhookSecret:env.LGU_QA_STRIPE_WEBHOOK_SECRET,pool,readerPool,catalog,
   approvals:{inbox,adultOperatorApproved:true,key:Buffer.from(env.LGU_QA_AUTH_KEY_HEX,'hex')},
   mail:createApprovedQaMailer({inbox,sendOnce})});
  await new Promise((ok,bad)=>{server.once('error',bad);server.listen(runtimePort,'0.0.0.0',ok);});
  return {close:cleanup,server};
 }catch(e){await cleanup();throw e;}
}
