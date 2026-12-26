import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
import {leaderboardRoleReady} from '../lib/lityfied-leaderboard-db-policy.mjs';
const {PGlite}=await import(process.env.PGLITE_ENTRY||'@electric-sql/pglite');
const adultSchema=await fs.readFile(new URL('../ops/lityfied-adult-accounts.sql',import.meta.url),'utf8');
const schema=await fs.readFile(new URL('../db/lityfied-leaderboards.sql',import.meta.url),'utf8');
const A='10000000-0000-4000-8000-000000000000',B='20000000-0000-4000-8000-000000000000';
test('isolated Postgres migration, scoped role, rate and cross-account isolation, single-use, ranking and deletion',async()=>{
 const db=new PGlite();try{await db.exec(adultSchema);await db.exec(schema);await db.exec(`INSERT INTO lityfied_adult.accounts(id,email,role,salt,verifier) VALUES ('${A}','a@example.test','player',repeat('a',32),repeat('a',64)),('${B}','b@example.test','player',repeat('b',32),repeat('b',64));CREATE ROLE leaderboard_web LOGIN;GRANT USAGE ON SCHEMA lityfied_leaderboards TO leaderboard_web;GRANT EXECUTE ON FUNCTION lityfied_leaderboards.issue(uuid,integer),lityfied_leaderboards.inspect(uuid,uuid),lityfied_leaderboards.accept(uuid,uuid,integer,integer),lityfied_leaderboards.board(),lityfied_leaderboards.mine(uuid),lityfied_leaderboards.erase(uuid) TO leaderboard_web;SET ROLE leaderboard_web;`);
 const q=(sql,params=[])=>db.query(sql,params);
 assert.equal(await leaderboardRoleReady(async(sql,args)=> (await q(sql,args)).rows),true);
 const start=(await q('SELECT * FROM lityfied_leaderboards.issue($1::uuid,$2)',[A,1])).rows[0];assert.ok(start.challenge);assert.equal(start.seed,1);assert.equal((await q('SELECT * FROM lityfied_leaderboards.issue($1::uuid,2)',[A])).rows.length,0);assert.equal((await q('SELECT * FROM lityfied_leaderboards.inspect($1::uuid,$2::uuid)',[B,start.challenge])).rows.length,0);
 assert.equal((await q('SELECT lityfied_leaderboards.accept($1::uuid,$2::uuid,100,2000) ok',[B,start.challenge])).rows[0].ok,false);
 assert.equal((await q('SELECT lityfied_leaderboards.accept($1::uuid,$2::uuid,100,90000) ok',[A,start.challenge])).rows[0].ok,false); // impossible wall clock
 await db.exec('RESET ROLE');await q("UPDATE lityfied_leaderboards.challenges SET issued_at=clock_timestamp()-interval '15 seconds' WHERE id=$1::uuid",[start.challenge]);await db.exec('SET ROLE leaderboard_web');
 assert.equal((await q('SELECT * FROM lityfied_leaderboards.inspect($1::uuid,$2::uuid)',[A,start.challenge])).rows.length,1);assert.equal((await q('SELECT * FROM lityfied_leaderboards.inspect($1::uuid,$2::uuid)',[A,start.challenge])).rows.length,0);assert.equal((await q('SELECT lityfied_leaderboards.accept($1::uuid,$2::uuid,900,10000) ok',[A,start.challenge])).rows[0].ok,true);
 assert.equal((await q('SELECT lityfied_leaderboards.accept($1::uuid,$2::uuid,1000,10000) ok',[A,start.challenge])).rows[0].ok,false);
 assert.equal((await q('SELECT * FROM lityfied_leaderboards.inspect($1::uuid,$2::uuid)',[A,start.challenge])).rows.length,0);
 const board=(await q('SELECT * FROM lityfied_leaderboards.board()')).rows;assert.equal(board.length,1);assert.deepEqual(Object.keys(board[0]),['pseudonym','score','elapsed_ms']);assert.match(board[0].pseudonym,/^Player-[a-f0-9]{12}$/);assert.equal(board[0].score,900);
 const mine=(await q('SELECT * FROM lityfied_leaderboards.mine($1::uuid)',[A])).rows;assert.deepEqual(mine,[{score:900,elapsed_ms:10000}]);assert.deepEqual((await q('SELECT * FROM lityfied_leaderboards.mine($1::uuid)',[B])).rows,[]);
 await assert.rejects(()=>q('SELECT * FROM lityfied_leaderboards.players'));await assert.rejects(()=>q('SELECT lityfied_leaderboards.prune()'));
 await db.exec('RESET ROLE');await db.exec("GRANT SELECT ON lityfied_leaderboards.players TO leaderboard_web;SET ROLE leaderboard_web");
 assert.equal(await leaderboardRoleReady(async(sql,args)=>(await q(sql,args)).rows),false);
 await db.exec('RESET ROLE');await db.exec("REVOKE SELECT ON lityfied_leaderboards.players FROM leaderboard_web;UPDATE lityfied_leaderboards.best_scores SET achieved_at=clock_timestamp()-interval '91 days';UPDATE lityfied_leaderboards.players SET last_issue=clock_timestamp()-interval '60 seconds';SET ROLE leaderboard_web");
 assert.equal((await q('SELECT * FROM lityfied_leaderboards.mine($1::uuid)',[A])).rows.length,0);assert.equal((await q('SELECT * FROM lityfied_leaderboards.board()')).rows.length,0);
 const fresh=(await q('SELECT * FROM lityfied_leaderboards.issue($1::uuid,$2)',[A,2])).rows[0];
 await db.exec('RESET ROLE');await q("UPDATE lityfied_leaderboards.challenges SET issued_at=clock_timestamp()-interval '15 seconds' WHERE id=$1::uuid",[fresh.challenge]);await db.exec('SET ROLE leaderboard_web');
 await q('SELECT * FROM lityfied_leaderboards.inspect($1::uuid,$2::uuid)',[A,fresh.challenge]);
 assert.equal((await q('SELECT lityfied_leaderboards.accept($1::uuid,$2::uuid,500,10000) ok',[A,fresh.challenge])).rows[0].ok,true);
 assert.deepEqual((await q('SELECT * FROM lityfied_leaderboards.mine($1::uuid)',[A])).rows,[{score:500,elapsed_ms:10000}]);
 await q('SELECT lityfied_leaderboards.erase($1::uuid)',[B]);assert.equal((await q('SELECT * FROM lityfied_leaderboards.board()')).rows.length,1);await db.exec('RESET ROLE');await q('DELETE FROM lityfied_adult.accounts WHERE id=$1::uuid',[A]);await db.exec('SET ROLE leaderboard_web');assert.equal((await q('SELECT * FROM lityfied_leaderboards.board()')).rows.length,0);assert.equal((await q('SELECT * FROM lityfied_leaderboards.mine($1::uuid)',[A])).rows.length,0);
 }finally{await db.close();}
});
