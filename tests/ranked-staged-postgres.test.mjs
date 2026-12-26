import {PRIVATE_BEST_ROLE_READY_SQL} from '../lib/private-best-policy.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {randomUUID,randomBytes} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_TEST_MODULE||'@electric-sql/pglite');
const core=await fs.readFile(new URL('../public/universe/games/boundary-blitz/game-core.js',import.meta.url),'utf8');
const game=await import('data:text/javascript;base64,'+Buffer.from(core).toString('base64'));
function solve(seed,step,firstWrong=false){
 const s=game.createDuel(seed),events=[];game.startDuel(s);let t=0;
 while(s.phase==='playing'&&t<90000){t+=step;game.advanceDuel(s,step/1000);if(s.stage==='incoming'){
 const correct=game.ATTACKS[s.attack].counter;let c=game.cardAvailability(s,correct).enabled?correct:'reset';
 if(firstWrong&&events.length===0)c=Object.keys(game.CARDS).find(x=>x!==correct&&x!=='reset'&&game.cardAvailability(s,x).enabled);
 if(game.chooseCard(s,c))events.push({atMs:t,card:c});
 }}
 return {events,finishMs:t,score:s.phase==='won'?s.score:null};
}
test('ranked DB: exact authoritative replay, two-account isolation, consent, one attempt, throttle and derived XP',async()=>{
 const db=new PGlite();const q=(sql,args=[])=>db.query(sql,args);const one=async(sql,args=[])=> (await q(sql,args)).rows[0];
 const as=async(name,sql,args=[])=>{await db.exec('SET SESSION AUTHORIZATION '+name);try{return await q(sql,args)}finally{await db.exec('RESET SESSION AUTHORIZATION; SET SESSION AUTHORIZATION postgres;')}};
 const api='ranked_fixture_api',other='ranked_fixture_other';const signatures=['set_consent(text,bigint,boolean)','issue(text,bigint)','submit_run(text,bigint,uuid,jsonb,integer)','board(text)'];
 const invoke=async(fn,args)=>(await as(api,'SELECT lityfied_ranked.'+fn+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') AS result',args)).rows[0].result;
 try{
 for(const f of ['lityfied-adult-accounts.sql','lityfied-ranked-staged.sql'])await db.exec(await fs.readFile(new URL('../ops/'+f,import.meta.url),'utf8'));
 for(const t of ['consent','throttle','challenges','best'])assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_ranked.'+t)).n,0);
 await db.exec('CREATE ROLE '+api+' LOGIN; CREATE ROLE '+other+' LOGIN; GRANT USAGE ON SCHEMA lityfied_ranked TO '+api+'; GRANT EXECUTE ON FUNCTION '+signatures.map(s=>'lityfied_ranked.'+s).join(',')+' TO '+api+';');
 const defs=(await q("SELECT p.prosecdef,p.proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='lityfied_ranked'")).rows;
 assert.ok(defs.every(f=>f.prosecdef&&f.proconfig.includes('search_path=pg_catalog')));
 for(const t of ['consent','throttle','challenges','best']){
 assert.equal((await one("SELECT has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE') AS ok",[api,'lityfied_ranked.'+t])).ok,false);
 assert.equal((await one("SELECT relrowsecurity AS rls FROM pg_class WHERE oid=$1::regclass",['lityfied_ranked.'+t])).rls,true);
 }
 await assert.rejects(as(api,'SELECT * FROM lityfied_ranked.best'),/permission denied/i);
 await assert.rejects(as(other,'SELECT * FROM lityfied_ranked.board($1)',['0'.repeat(64)]),/permission denied/i);
 await assert.rejects(as(api,'SELECT lityfied_ranked.replay(0,$1,1000)',['[]']),/permission denied/i);
 await assert.rejects(as(api,'SELECT lityfied_ranked.prune()'),/permission denied/i);
 // Fixture-only owner directly compares SQL against actual game JS, never a runtime grant.
 let wins=0;
 for(let seed=0;seed<3;seed++)for(const step of [951,1000,1300,1400,1750])for(const wrong of [false,true]){
 const v=solve(seed,step,wrong);if(v.score===null)continue;wins++;
 const result=(await one('SELECT lityfied_ranked.replay($1,$2,$3) AS score',[seed,JSON.stringify(v.events),v.finishMs])).score;
 assert.equal(result,v.score,JSON.stringify({seed,step,wrong}));
 }
 assert.ok(wins>=15);
 for(const malformed of ['{}','[null]','[{"atMs":1.5,"card":"verify"}]','[{"atMs":1,"card":"verify","score":10000}]','[{"atMs":1,"card":"verify"},{"atMs":1,"card":"limit"}]'])assert.equal((await one('SELECT lityfied_ranked.replay(0,$1,1000) AS score',[malformed])).score,null);
 const ids={};
 for(const [name,role] of [['a','player'],['b','client'],['owner','owner'],['expired','player'],['revoked','player'],['disabled','player']]){
 const id=randomUUID(),digest=randomBytes(32).toString('hex');ids[name]={id,digest};
 await q('INSERT INTO lityfied_adult.accounts(id,email,role,salt,verifier,mfa_envelope,disabled_at) VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $7 THEN now() ELSE NULL END)',[id,name+'@example.test',role,'a'.repeat(32),'b'.repeat(64),role==='owner'?'A'.repeat(64):null,name==='disabled']);
 await q("INSERT INTO lityfied_adult.sessions(digest,account_id,expires_at,revoked_at) VALUES($1,$2,now()+CASE WHEN $3 THEN interval '-1 minute' ELSE interval '1 hour' END,CASE WHEN $4 THEN now() ELSE NULL END)",[digest,id,name==='expired',name==='revoked']);
 }
 const [a,b,o,x,r,z]=['a','b','owner','expired','revoked','disabled'].map(k=>ids[k].digest);
 for(const digest of [x,r,z,'0'.repeat(64)]){assert.equal((await invoke('board',[digest])).status,'not_found');assert.equal((await invoke('issue',[digest,0])).status,'not_found')}
 assert.equal((await invoke('issue',[a,0])).status,'consent_required');
 assert.equal((await invoke('set_consent',[a,0,true])).status,'enabled');assert.equal((await invoke('set_consent',[b,0,true])).status,'enabled');
 const ca=await invoke('issue',[a,0]);const cb=await invoke('issue',[b,0]);assert.equal(ca.status,'issued');assert.equal(cb.status,'issued');
 assert.equal((await invoke('issue',[a,0])).status,'rate_limited');
 const va=solve(ca.seed,1000),vb=solve(cb.seed,1300);assert.ok(va.score&&vb.score);
 assert.equal((await invoke('submit_run',[b,0,ca.challenge,JSON.stringify(va.events),va.finishMs])).status,'not_found');
 assert.equal((await invoke('submit_run',[a,0,ca.challenge,JSON.stringify(va.events),va.finishMs])).status,'invalid_replay'); // no wall time yet
 await q("UPDATE lityfied_ranked.challenges SET issued_at=clock_timestamp()-interval '100 seconds' WHERE id=$1",[ca.challenge]);
 assert.equal((await invoke('submit_run',[a,0,ca.challenge,JSON.stringify(va.events),va.finishMs])).status,'not_found'); // consumed invalid attempt
 await q("UPDATE lityfied_ranked.challenges SET issued_at=clock_timestamp()-interval '100 seconds' WHERE id=$1",[cb.challenge]);
 const accepted=await invoke('submit_run',[b,0,cb.challenge,JSON.stringify(vb.events),vb.finishMs]);
 assert.equal(accepted.score,vb.score);assert.equal(accepted.best_xp,Math.floor(vb.score/100));assert.equal((await invoke('submit_run',[b,0,cb.challenge,JSON.stringify(vb.events),vb.finishMs])).status,'not_found');
 // Read-only role must never inherit the shared board, replay or table access.
 const reader='private_best_reader';
 await db.exec('CREATE ROLE '+reader+' LOGIN; GRANT USAGE ON SCHEMA lityfied_ranked TO '+reader+'; GRANT EXECUTE ON FUNCTION lityfied_ranked.personal_best(text) TO '+reader);
 const ready=async()=> (await as(reader,PRIVATE_BEST_ROLE_READY_SQL)).rows[0].ready;
 const best=async digest=>(await as(reader,'SELECT lityfied_ranked.personal_best($1) AS result',[digest])).rows[0].result;
 assert.equal(await ready(),true);
 await assert.rejects(as(reader,'SELECT lityfied_ranked.board($1)',[a]),/permission denied/i);
 await db.exec('GRANT EXECUTE ON FUNCTION lityfied_ranked.board(text) TO '+reader);
 assert.equal(await ready(),false);
 await db.exec('REVOKE EXECUTE ON FUNCTION lityfied_ranked.board(text) FROM '+reader);
 await db.exec('GRANT SELECT(score) ON lityfied_ranked.best TO '+reader);
 assert.equal(await ready(),false);
 await db.exec('REVOKE SELECT(score) ON lityfied_ranked.best FROM '+reader);
 assert.equal(await ready(),true);
 const second=randomBytes(32).toString('hex');
 await q("INSERT INTO lityfied_adult.sessions(digest,account_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[second,ids.b.id]);
 assert.deepEqual(await best(second),{status:'ok',best:{score:vb.score,elapsed_ms:vb.finishMs,xp:accepted.best_xp}});
 assert.deepEqual(await best(a),{status:'ok',best:null});
 assert.deepEqual(await best(o),{status:'consent_required'});
 for(const digest of [x,r,z,'0'.repeat(64)])assert.deepEqual(await best(digest),{status:'not_found'});
 await q('UPDATE lityfied_adult.sessions SET revoked_at=now() WHERE digest=$1',[second]);
 assert.deepEqual(await best(second),{status:'not_found'});
 const board=(await invoke('board',[a])).entries;assert.equal(board.length,1);assert.deepEqual(Object.keys(board[0]).sort(),['elapsed_ms','pseudonym','score','xp']);assert.match(board[0].pseudonym,/^Player-[a-f0-9]{12}$/);assert.equal(board[0].score,vb.score);
 await db.exec('GRANT SELECT ON lityfied_ranked.best TO '+api);assert.equal((await as(api,'SELECT * FROM lityfied_ranked.best')).rows.length,0);await db.exec('REVOKE SELECT ON lityfied_ranked.best FROM '+api);
 await assert.rejects(as(api,'SELECT lityfied_ranked.submit_run($1,0,$2,$3,1000,99999)',[a,ca.challenge,'[]']),/does not exist/i);
 assert.equal((await invoke('set_consent',[a,0,false])).generation,1);assert.equal((await invoke('set_consent',[a,1,true])).status,'enabled');assert.equal((await invoke('issue',[a,1])).status,'rate_limited');
 assert.equal((await invoke('issue',[a,0])).status,'conflict');
 assert.equal((await invoke('board',[o])).entries.length,1);
 await q("UPDATE lityfied_ranked.throttle SET next_issue_at=clock_timestamp()-interval '1 second' WHERE account_id=$1",[ids.a.id]);
 const next=await invoke('issue',[a,1]);assert.equal(next.status,'issued');
 await q("UPDATE lityfied_ranked.challenges SET issued_at=clock_timestamp()-interval '100 seconds' WHERE id=$1",[next.challenge]);
 assert.equal((await invoke('submit_run',[a,1,next.challenge,JSON.stringify([{atMs:1,card:'verify',score:9000}]),1])).status,'invalid_replay');
 assert.equal((await invoke('submit_run',[a,1,next.challenge,'[]',1])).status,'not_found');
 await q("UPDATE lityfied_ranked.throttle SET next_issue_at=clock_timestamp()-interval '1 second' WHERE account_id=$1",[ids.a.id]);
 const third=await invoke('issue',[a,1]);const vc=solve(third.seed,1000);
 await q("UPDATE lityfied_ranked.challenges SET issued_at=clock_timestamp()-interval '100 seconds' WHERE id=$1",[third.challenge]);
 const secondAccepted=await invoke('submit_run',[a,1,third.challenge,JSON.stringify(vc.events),vc.finishMs]);assert.equal(secondAccepted.score,vc.score);assert.equal((await invoke('board',[b])).entries.length,2);
 assert.equal((await invoke('set_consent',[b,0,false])).generation,1);assert.equal((await invoke('board',[a])).entries.length,1);
 await q("UPDATE lityfied_ranked.best SET achieved_at=clock_timestamp()-interval '91 days' WHERE account_id=$1",[ids.a.id]);
 assert.deepEqual(await best(a),{status:'ok',best:null});
 assert.deepEqual((await invoke('board',[a])).entries,[]);
 await q("UPDATE lityfied_ranked.throttle SET next_issue_at=clock_timestamp()-interval '1 second' WHERE account_id=$1",[ids.a.id]);
 const fresh=await invoke('issue',[a,1]),vf=solve(fresh.seed,1400,true);
 await q("UPDATE lityfied_ranked.challenges SET issued_at=clock_timestamp()-interval '100 seconds' WHERE id=$1",[fresh.challenge]);
 assert.equal((await invoke('submit_run',[a,1,fresh.challenge,JSON.stringify(vf.events),vf.finishMs])).score,vf.score);
 assert.equal((await invoke('board',[a])).entries[0].score,vf.score); // expired better score replaced
 await q("UPDATE lityfied_ranked.throttle SET next_issue_at=clock_timestamp()-interval '1 second' WHERE account_id=$1",[ids.a.id]);
 const expiredChallenge=await invoke('issue',[a,1]);
 await q("UPDATE lityfied_ranked.challenges SET issued_at=clock_timestamp()-interval '6 minutes' WHERE id=$1",[expiredChallenge.challenge]);
 assert.equal((await invoke('submit_run',[a,1,expiredChallenge.challenge,'[]',1000])).status,'not_found');
 await q("DELETE FROM lityfied_adult.accounts WHERE id=$1",[ids.a.id]);assert.equal((await one('SELECT count(*)::int AS n FROM lityfied_ranked.challenges WHERE account_id=$1',[ids.a.id])).n,0);
 }finally{await db.close()}
});

test('sponsor rate card alternate draft uses only branded contact',async()=>{
 const source=await fs.readFile(new URL('../src/components/SponsorRateCard.tsx',import.meta.url),'utf8');
 assert.deepEqual(source.match(/mailto:[^?]+/gi),['mailto:contact@lityfied.com']);
 assert.doesNotMatch(source,/@gmail\.com|[?&]b?cc=/i);
});
