import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';
import {createAdultAccountService,adultInviteDigest} from '../lib/lityfied-adult-account.mjs';
import {ADULT_RUNTIME_ROUTINES,adultRoleReady} from '../lib/lityfied-adult-db-policy.mjs';
import {LEADERBOARD_RUNTIME_ROUTINES} from '../lib/lityfied-leaderboard-db-policy.mjs';
import {createLeaderboardService} from '../lib/lityfied-leaderboard-service.mjs';
import {createDuel,startDuel,advanceDuel,chooseCard,cardAvailability,ATTACKS} from '../public/universe/games/boundary-blitz/game-core.js';
const ORIGIN='https://lityfied.com';
function solve(seed){const s=createDuel(seed),events=[];startDuel(s);let t=0;while(s.phase==='playing'){t+=1000;advanceDuel(s,1);if(s.stage==='incoming'){const card=ATTACKS[s.attack].counter,chosen=cardAvailability(s,card).enabled?card:'reset';if(chooseCard(s,chosen))events.push({atMs:t,card:chosen});}}assert.equal(s.phase,'won');return {events,finishMs:t,score:s.score};}
test('actual guarded HTTP service: real adult authentication, verified replay, two devices + isolated second account, fail-closed and deletion',async()=>{
 const db=new PGlite();let server;
 try{
  for(const f of ['../ops/lityfied-adult-accounts.sql','../db/lityfied-leaderboards.sql'])await db.exec(await fs.readFile(new URL(f,import.meta.url),'utf8'));
  await db.exec("CREATE ROLE adult_web LOGIN;CREATE ROLE leaderboard_web LOGIN;GRANT USAGE ON SCHEMA lityfied_adult TO adult_web;GRANT USAGE ON SCHEMA lityfied_leaderboards TO leaderboard_web;GRANT EXECUTE ON FUNCTION "+ADULT_RUNTIME_ROUTINES.join(',')+" TO adult_web;GRANT EXECUTE ON FUNCTION "+LEADERBOARD_RUNTIME_ROUTINES.join(',')+" TO leaderboard_web");
  let queue=Promise.resolve();
  const query=role=>(sql,args=[])=>{const p=queue.then(async()=>{await db.exec('SET SESSION AUTHORIZATION '+role);try{return (await db.query(sql,args)).rows;}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;');}});queue=p.catch(()=>{});return p;};
  const aq=query('adult_web'),lq=query('leaderboard_web'),pepper=randomBytes(48).toString('base64url');
  const auth=createAdultAccountService({origin:ORIGIN,pepper,query:aq});
  const board=createLeaderboardService({configured:true,authorize:async req=>await adultRoleReady(aq)?auth.identity(req):null,queryFactory:()=>lq});
  const disabled=createLeaderboardService({configured:false,authorize:async()=>{throw Error('must not authenticate');},queryFactory:()=>{throw Error('must not access database');}});
  assert.equal((await disabled.get(new Request(ORIGIN+'/adult/api/leaderboard'))).status,503);
  server=http.createServer(async(req,res)=>{
   const pieces=[];for await(const c of req)pieces.push(c);
   const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join('; '):v);
   const request=new Request(ORIGIN+req.url,{method:req.method,headers,...(pieces.length?{body:Buffer.concat(pieces)}:{})});
   const response=req.url.startsWith('/adult/api/account/')?await auth.handle(request,req.url.split('/').at(-1)):await (request.method==='GET'?board.get(request):board.post(request));
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,session={};
  let checks=0;
  async function call(device,path,status,body,extra={}){
   const headers={Origin:ORIGIN,'Sec-Fetch-Site':'same-origin',...(session[device]?{Cookie:session[device]}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...extra};
   const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,...(body!==undefined?{body:JSON.stringify(body)}:{})});
   const d=await r.json();assert.equal(r.status,status,JSON.stringify({device,path,actual:r.status,d}));assert.equal(r.headers.get('cache-control'),'no-store');checks++;
   const c=r.headers.get('set-cookie');if(c){assert.match(c,/; Path=\/adult; Secure; HttpOnly; SameSite=Strict;/);session[device]=c.split(';')[0];}return d;
  }
  const ap='/adult/api/account/',bp='/adult/api/leaderboard';
  await call('none',bp,401);await call('none',bp,403,undefined,{'Sec-Fetch-Site':'cross-site'});
  const fixtures={};
  for(const name of ['a','b']){
   const invite=randomBytes(32).toString('base64url'),email=name+'@example.test',password='Synthetic-LB-fixture-'+name;
   fixtures[name]={email,password};await db.query("INSERT INTO lityfied_adult.invites(digest,email,role,expires_at) VALUES($1,$2,'player',now()+interval '1 day')",[adultInviteDigest(invite),email]);
   await call(name,ap+'activate',200,{invite,email,password,adult:true});await call(name,ap+'login',200,{email,password});
  }
  await call('a-other-device',ap+'login',200,fixtures.a);
  assert.notEqual(session.a,session['a-other-device']);
  const A=await call('a',ap+'me',200),A2=await call('a-other-device',ap+'me',200),B=await call('b',ap+'me',200);
  assert.equal(A.accountId,A2.accountId);assert.notEqual(A.accountId,B.accountId);
  assert.equal((await call('a',bp,200)).personalBest,null);assert.equal((await call('b',bp,200)).personalBest,null);
  const start=await call('a',bp,201,{action:'start'}),win=solve(start.seed),submit={action:'submit',challenge:start.challenge,events:win.events,finishMs:win.finishMs};
  await call('a',bp,400,{...submit,score:99999});
  await call('a',bp,400,{...submit,accountId:B.accountId});
  await call('b',bp,404,submit);
  // Synthetic clock fixture only: age this isolated challenge to the actual replay duration.
  await db.query("UPDATE lityfied_leaderboards.challenges SET issued_at=clock_timestamp()-make_interval(secs=>$2::double precision) WHERE id=$1::uuid",[start.challenge,win.finishMs/1000+1]);
  const accepted=await call('a',bp,200,submit);assert.equal(accepted.score,win.score);assert.equal(accepted.elapsedMs,win.finishMs);
  await call('a',bp,404,submit);
  const a=await call('a',bp,200),a2=await call('a-other-device',bp,200),b=await call('b',bp,200);
  assert.deepEqual(a.personalBest,{score:win.score,elapsed_ms:win.finishMs});assert.deepEqual(a2.personalBest,a.personalBest);assert.equal(b.personalBest,null);
  assert.deepEqual(Object.keys(a.entries[0]).sort(),['elapsed_ms','pseudonym','score']);
  // Prove mine is independent of top 50 using only synthetic isolated ranking rows.
  await db.exec("INSERT INTO lityfied_adult.accounts(email,role,salt,verifier) SELECT 'rank-fixture-'||i||'@example.test','player',repeat('f',32),repeat('f',64) FROM generate_series(1,50) i;INSERT INTO lityfied_leaderboards.players(account_id) SELECT id FROM lityfied_adult.accounts WHERE email LIKE 'rank-fixture-%';INSERT INTO lityfied_leaderboards.best_scores(account_id,ruleset,score,elapsed_ms) SELECT id,'boundary-blitz-v1',10000,1 FROM lityfied_adult.accounts WHERE email LIKE 'rank-fixture-%'");
  const outside=await call('a-other-device',bp,200);assert.equal(outside.entries.length,50);assert.ok(outside.entries.every(r=>r.score===10000));assert.deepEqual(outside.personalBest,a.personalBest);
  const noId=await call('b',bp+'?accountId='+A.accountId,200);assert.equal(noId.personalBest,null);
  await db.exec('GRANT SELECT ON lityfied_leaderboards.players TO leaderboard_web');await call('a',bp,503);await call('a',bp,503,{action:'start'});
  await db.exec('REVOKE SELECT ON lityfied_leaderboards.players FROM leaderboard_web');assert.deepEqual((await call('a',bp,200)).personalBest,a.personalBest);
  await call('a-other-device',bp,200,{action:'erase'});assert.equal((await call('a',bp,200)).personalBest,null);assert.equal((await call('b',bp,200)).entries.length,50);
  await db.query('DELETE FROM lityfied_adult.accounts WHERE id=$1::uuid',[B.accountId]);await call('b',bp,401);
  console.log('PASS',checks,'actual loopback HTTP assertions; two adult accounts, three independent sessions, server replay recompute, top-50 independence, no caller ID, permission drift 503, erase across devices.');
 }finally{if(server)await new Promise(r=>server.close(r));await db.close();}
});
