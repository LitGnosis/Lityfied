// Disposable synthetic browser fixture: actual released account UI, SQL and API services.
// Never mount this server in production.
import fs from 'node:fs/promises';
import https from 'node:https';
import {randomBytes} from 'node:crypto';
import {createAdultAccountService,adultInviteDigest} from '../lib/lityfied-adult-account.mjs';
import {createCloudSyncService,CLOUD_SYNC_ROUTINES} from '../lib/lityfied-cloud-sync-http.mjs';
import guide from '../public/universe/live-guide-core.js';
import {buildTvFeed} from '../lib/lityfied-watch-guide.mjs';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
const db=new PGlite(),pepper=randomBytes(48).toString('base64url');
const read=f=>fs.readFile(new URL('../ops/'+f,import.meta.url),'utf8');
for(const f of ['lityfied-adult-accounts.sql','lityfied-watch-commerce-staged.sql','lityfied-cloud-sync-staged.sql','lityfied-cloud-sync-registry.review.sql'])await db.exec(await read(f));
await db.exec("CREATE ROLE adult_app LOGIN; GRANT USAGE ON SCHEMA lityfied_adult TO adult_app; GRANT EXECUTE ON FUNCTION lityfied_adult.ready(),lityfied_adult.begin_activation(text,text,text),lityfied_adult.claim_invite(text,text,text,text),lityfied_adult.begin_login(text,text,text),lityfied_adult.finish_login(text,text,text,bigint),lityfied_adult.identity(text),lityfied_adult.revoke(text),lityfied_adult.list_deals(text),lityfied_adult.read_deal(text,uuid),lityfied_adult.list_clients(text),lityfied_adult.open_deal(text,uuid,text),lityfied_adult.advance(text,uuid,text,text) TO adult_app;");
await db.exec('CREATE ROLE cloud_app LOGIN; GRANT USAGE ON SCHEMA lityfied_adult,lityfied_watch,lityfied_sync TO cloud_app; GRANT EXECUTE ON FUNCTION '+CLOUD_SYNC_ROUTINES.join(',')+' TO cloud_app;');
const fixtures=['a','b'].map(x=>({email:x+'@example.test',invite:randomBytes(32).toString('base64url'),password:randomBytes(24).toString('base64url')}));
for(const f of fixtures)await db.query("INSERT INTO lityfied_adult.invites(digest,email,role,expires_at) VALUES($1,$2,'player',now()+interval '1 hour')",[adultInviteDigest(f.invite),f.email]);
let queue=Promise.resolve(),adult,sync;
function query(role){return (sql,args=[])=>{const p=queue.then(async()=>{await db.exec('SET SESSION AUTHORIZATION '+role);try{return (await db.query(sql,args)).rows;}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;')}});queue=p.catch(()=>{});return p;};}
const familyBase='/family/bubbles-pop/';
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"};
const server=https.createServer({key:await fs.readFile(process.env.QA_TLS_KEY),cert:await fs.readFile(process.env.QA_TLS_CERT)},async(req,res)=>{
 try{
  const path=new URL(req.url,'https://localhost').pathname;
  if(path==='/api/watch/tv-feed.json'){if(req.headers.cookie){res.writeHead(500);res.end();return;}res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(buildTvFeed()));return;}
  if(path.startsWith('/adult/api/')){
   const parts=[];for await(const c of req)parts.push(c);const h=new Headers();for(const[k,v]of Object.entries(req.headers))if(v!==undefined)h.set(k,Array.isArray(v)?v.join('; '):v);
   const r=new Request(origin+req.url,{method:req.method,headers:h,...(parts.length?{body:Buffer.concat(parts)}:{})});const out=await(path.startsWith('/adult/api/account/')?adult:sync).handle(r,path.split('/').at(-1));res.writeHead(out.status,Object.fromEntries(out.headers));res.end(await out.text());return;
  }
  if(path.startsWith('/adult/account/')||path.startsWith(familyBase)){
   const file=path.endsWith('/')?path+'index.html':path;
   if(!/^(?:\/adult\/account\/|\/family\/bubbles-pop\/)[a-z.-]+$/.test(file)){res.writeHead(404);res.end();return;}
   if(path.startsWith(familyBase)&&(req.headers.cookie||'').includes('__Secure-lityfied_adult')){res.writeHead(500);res.end('adult cookie leaked');return;}
   const ext=file.slice(file.lastIndexOf('.'));if(!mime[ext]){res.writeHead(404);res.end();return;}
   res.writeHead(200,{...headers,'Content-Type':mime[ext],...(path.startsWith(familyBase)?{'Content-Security-Policy':headers['Content-Security-Policy'].replace("connect-src 'self'","connect-src 'none'")}:{})});res.end(await fs.readFile(new URL('../public'+file,import.meta.url)));return;
  }
  res.writeHead(404);res.end();
 }catch{res.writeHead(503);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='https://localhost:'+server.address().port;
const accountQuery=query('adult_app');
adult=createAdultAccountService({origin,pepper,query:accountQuery});
sync=createCloudSyncService({origin,pepper,query:query('cloud_app'),accountReady:async()=> (await accountQuery('SELECT lityfied_adult.ready() AS ready'))[0]?.ready===true});
console.log(JSON.stringify({origin,fixtures,watchItem:'cosmic-cycles-moon',channel:'space',startAt:guide.upcoming('space',Date.now(),2)[1].start}));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,async()=>{server.close();await db.close();process.exit(0);});
