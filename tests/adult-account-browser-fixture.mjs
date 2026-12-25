/* Isolated QA server for actual UI browser; never deploy. Ephemeral credentials only. */
import fs from 'node:fs/promises';import https from 'node:https';import {randomBytes} from 'node:crypto';import {createAdultAccountService,adultInviteDigest} from '../lib/lityfied-adult-account.mjs';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');const db=new PGlite();
await db.exec(await fs.readFile(new URL('../ops/lityfied-adult-accounts.sql',import.meta.url),'utf8'));
await db.exec(`CREATE ROLE adult_app LOGIN;GRANT USAGE ON SCHEMA lityfied_adult TO adult_app;GRANT EXECUTE ON FUNCTION lityfied_adult.ready(),lityfied_adult.begin_activation(text,text,text),lityfied_adult.claim_invite(text,text,text,text),lityfied_adult.begin_login(text,text,text),lityfied_adult.finish_login(text,text,text,bigint),lityfied_adult.identity(text),lityfied_adult.revoke(text),lityfied_adult.list_deals(text),lityfied_adult.read_deal(text,uuid),lityfied_adult.list_clients(text),lityfied_adult.open_deal(text,uuid,text),lityfied_adult.advance(text,uuid,text,text) TO adult_app;`);
const fixture={email:'synthetic-ui@example.test',invite:randomBytes(32).toString('base64url'),password:'Synthetic UI testing only 72'};
await db.query("INSERT INTO lityfied_adult.invites(digest,email,role,expires_at) VALUES($1,$2,'client',now()+interval '1 day')",[adultInviteDigest(fixture.invite),fixture.email]);
let service,queue=Promise.resolve();
const server=https.createServer({key:await fs.readFile(process.env.QA_TLS_KEY),cert:await fs.readFile(process.env.QA_TLS_CERT)},async(req,res)=>{
 try{
  if(req.url==='/family/qa-fixture'){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({adultCookieReceived:(req.headers.cookie||'').includes('__Secure-lityfied_adult')}));return;}
  if(req.url.startsWith('/adult/account/')){
   const file=req.url.split('/').at(-1)||'index.html',type={'index.html':'text/html','account.js':'text/javascript','account.css':'text/css','cloud-sync-ui.mjs':'text/javascript','cloud-sync-client.mjs':'text/javascript','studio-metadata-ui.mjs':'text/javascript'}[file];
   if(!type){res.writeHead(404);res.end();return;}
   res.writeHead(200,{'content-type':type,'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(await fs.readFile(new URL('../public/adult/account/'+file,import.meta.url)));return;
  }
  if(req.url.startsWith('/adult/api/account/')){
   const chunks=[];for await(const c of req)chunks.push(c);const headers=new Headers();
   for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join('; '):v);
   const origin='https://localhost:'+server.address().port,action=req.url.split('?')[0].split('/').at(-1),request=new Request(origin+req.url,{method:req.method,headers,...(chunks.length?{body:Buffer.concat(chunks)}:{})});
   const r=await service.handle(request,action);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text());return;
  }res.writeHead(404);res.end();
 }catch{res.writeHead(503);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='https://localhost:'+server.address().port;
service=createAdultAccountService({origin,pepper:randomBytes(48).toString('base64url'),query:async(sql,args)=>{const p=queue.then(async()=>{await db.exec('SET SESSION AUTHORIZATION adult_app');try{return (await db.query(sql,args)).rows;}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;');}});queue=p.catch(()=>{});return p;}});
console.log(JSON.stringify({origin,fixture})); // test harness only, captured in memory; no live credentials.
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,async()=>{server.close();await db.close();process.exit(0);});
