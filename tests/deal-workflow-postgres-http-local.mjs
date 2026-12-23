import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE || '@electric-sql/pglite');
const db=new PGlite();
for (const file of ['lityfied-inquiries-review.sql','lityfied-deal-workflow-staged.sql']) {
  await db.exec(await fs.readFile(new URL('../ops/'+file,import.meta.url),'utf8'));
}
await db.exec(`CREATE ROLE deal_owner LOGIN; CREATE ROLE buyer_a LOGIN; CREATE ROLE buyer_b LOGIN; CREATE ROLE intake_only LOGIN;
INSERT INTO lityfied_deals.principals VALUES ('deal_owner','owner'),('buyer_a','client'),('buyer_b','client');
GRANT USAGE ON SCHEMA lityfied_deals TO deal_owner,buyer_a,buyer_b;
GRANT EXECUTE ON FUNCTION lityfied_deals.open_deal(text,name) TO deal_owner;
GRANT EXECUTE ON FUNCTION lityfied_deals.read_deal(uuid),lityfied_deals.advance(uuid,text,text) TO deal_owner,buyer_a,buyer_b;
GRANT USAGE ON SCHEMA lityfied_intake TO intake_only;
GRANT EXECUTE ON FUNCTION lityfied_intake.submit(text,text,text,text,text,text) TO intake_only;
`);
// QA-only loopback bearer fixture. Tokens are random, held only in memory and
// never persisted or logged. This is NOT production authentication or a hosted API.
const tokens = new Map(['deal_owner','buyer_a','buyer_b','intake_only'].map(r=>[r,randomBytes(24).toString('hex')]));
const roles = new Map([...tokens].map(([role, token])=>[token,role]));
let queue=Promise.resolve();
function inRole(role, action) {
  const item=queue.then(async()=>{
    await db.exec('SET SESSION AUTHORIZATION '+role); // role comes exclusively from fixture map
    try { return await action(); } finally { await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;'); }
  });
  queue=item.catch(()=>{});
  return item;
}
function respond(res,status,data){
  res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});
  res.end(JSON.stringify(data));
}
const server=http.createServer(async(req,res)=>{
  const role=roles.get(/^Bearer ([0-9a-f]{48})$/.exec(req.headers.authorization||'')?.[1]);
  if(!role)return respond(res,401,{status:'unauthorized'});
  const chunks=[];
  for await (const chunk of req) chunks.push(chunk);
  try {
    const body=chunks.length ? JSON.parse(Buffer.concat(chunks)) : {};
    const outcome=await inRole(role,async()=>{
      let rows;
      if(req.method==='POST' && req.url==='/test/intake'){
        rows=await db.query("SELECT lityfied_intake.submit($1,'licensing',$2,'Test org','US','Synthetic project interest') AS status",[body.ref,body.email]);
        return [202,rows.rows[0]];
      }
      if(req.method==='POST'&&req.url==='/test/deal'){
        rows=await db.query('SELECT lityfied_deals.open_deal($1,$2::name) AS id',[body.ref,body.client]);
        return [201,rows.rows[0]];
      }
      const deal=/^\/test\/deal\/([0-9a-f-]{36})$/.exec(req.url)?.[1];
      if(deal && req.method==='GET'){
        rows=await db.query('SELECT * FROM lityfied_deals.read_deal($1::uuid)',[deal]);
        return rows.rows.length ? [200,rows.rows[0]] : [404,{status:'not_found'}];
      }
      if(deal && req.method==='POST') {
        rows=await db.query('SELECT lityfied_deals.advance($1::uuid,$2,$3) AS status',[deal,body.expected,body.target]);
        const result=rows.rows[0];
        return [{advanced:200,not_found:404,conflict:409,transition_denied:403}[result.status],result];
      }
      return [404,{status:'not_found'}];
    });
    respond(res,...outcome);
  }catch(err){respond(res,err.code==='42501'?403:500,{status:'unavailable'});}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
async function call(role,method,url,status,body){
  const r=await fetch(base+url,{method,headers:{authorization:'Bearer '+(tokens.get(role)||'bad'),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const data=await r.json();
  assert.equal(r.status,status,JSON.stringify({role,method,url,actual:r.status,data}));
  return data;
}
const refA='a'.repeat(64),refB='b'.repeat(64);
try {
 await call('unknown','GET','/test/deal',401);
 await call('intake_only','POST','/test/intake',202,{ref:refA,email:'a@example.test'});
 await call('intake_only','POST','/test/intake',202,{ref:refB,email:'b@example.test'});
 const a=(await call('deal_owner','POST','/test/deal',201,{ref:refA,client:'buyer_a'})).id;
 const b=(await call('deal_owner','POST','/test/deal',201,{ref:refB,client:'buyer_b'})).id;
 assert.equal((await call('deal_owner','POST','/test/deal',201,{ref:refA,client:'buyer_a'})).id,a);
 await call('deal_owner','POST','/test/deal',403,{ref:refA,client:'buyer_b'});
 await call('buyer_a','POST','/test/deal',403,{ref:refA,client:'buyer_a'});
 await call('buyer_b','GET','/test/deal/'+a,404);
 await call('buyer_a','GET','/test/deal/'+b,404);
 await call('buyer_b','POST','/test/deal/'+a,404,{expected:'inquiry_received',target:'proposal_ready'});
 await call('intake_only','GET','/test/deal/'+a,403);
 assert.deepEqual(Object.keys(await call('buyer_a','GET','/test/deal/'+a,200)).sort(),['id','state','updated_at']);
 const advance=(role,expected,target,status=200)=>call(role,'POST','/test/deal/'+a,status,{expected,target});
 await advance('buyer_a','inquiry_received','proposal_ready',403);
 await advance('deal_owner',null,'proposal_ready',409);
 await advance('deal_owner','inquiry_received',null,403);
 await advance('deal_owner','inquiry_received','proposal_ready');
 await advance('deal_owner','inquiry_received','proposal_ready',409);
 await advance('deal_owner','proposal_ready','proposal_approved',403);
 await advance('buyer_a','proposal_ready','proposal_approved');
 await advance('buyer_a','proposal_approved','delivery_ready',403);
 await advance('deal_owner','proposal_approved','in_production');
 await advance('deal_owner','in_production','delivery_ready');
 await advance('buyer_a','delivery_ready','delivery_accepted');
 assert.equal((await call('buyer_a','GET','/test/deal/'+a,200)).state,'delivery_accepted');
 assert.equal((await call('buyer_b','GET','/test/deal/'+b,200)).state,'inquiry_received');
 await assert.rejects(inRole('buyer_a',()=>db.query('SELECT * FROM lityfied_deals.deals')),/permission denied/);
 await assert.rejects(inRole('buyer_a',()=>db.query('SELECT * FROM lityfied_deals.history')),/permission denied/);
 await assert.rejects(inRole('deal_owner',()=>db.query('UPDATE lityfied_deals.deals SET state=\'delivery_accepted\'')),/permission denied/);
 assert.equal((await db.query('SELECT session_user')).rows[0].session_user,'postgres');
 assert.equal((await db.query('SELECT count(*) AS n FROM lityfied_deals.history WHERE deal_id=$1',[a])).rows[0].n,6);
 await db.query("UPDATE lityfied_intake.inquiries SET received_at=now()-interval '31 days' WHERE fingerprint=$1",[refA]);
 await call('buyer_a','GET','/test/deal/'+a,404);
 await advance('buyer_a','delivery_accepted','delivery_accepted',404);
 assert.equal((await db.query('SELECT lityfied_intake.purge_expired() AS n')).rows[0].n,1);
 assert.equal((await db.query('SELECT count(*) AS n FROM lityfied_deals.deals WHERE id=$1',[a])).rows[0].n,0);
 assert.equal((await db.query('SELECT count(*) AS n FROM lityfied_deals.history WHERE deal_id=$1',[a])).rows[0].n,0);
 console.log('PASS: real loopback HTTP + PostgreSQL engine; auth rejects missing token; distinct DB login roles; tenant isolation; idempotent open and stale transition; 6 ordered stage events; direct table access denied; expiry and purge cascade');
} finally {
 await new Promise(resolve=>server.close(resolve)); await db.close();
}
