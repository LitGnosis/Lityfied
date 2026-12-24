import test from 'node:test';import assert from 'node:assert/strict';
import {createRoomStore,CAPACITY} from '../lib/aura-room.mjs';
import {createAuraHandler} from '../lib/aura-room-http.mjs';
function fixture(){let n=100000;const store=createRoomStore({clock:()=>n,rng:()=>.5});return {store,tick:ms=>n+=ms,create:()=>store.handle({action:'create'}),join:room=>store.handle({action:'join',room}),poll:(r,t,seq,x=0,y=0,dodge=false)=>store.handle({action:'poll',room:r,seq,x,y,dodge},t)}}
test('private two-seat invitation, strong independent tokens and no token disclosure',()=>{const f=fixture(),a=f.create().body,b=f.join(a.room).body;assert.equal(a.room.length,24);assert.equal(a.token.length,43);assert.notEqual(a.token,b.token);assert.equal(b.state.players.length,2);assert.equal(f.join(a.room).status,404);assert.equal(f.poll(a.room,'A'.repeat(43),0).status,404);assert.equal(JSON.stringify(b.state).includes(a.token),false)});
test('server-controlled motion score, stale and impossible input rejected',()=>{const f=fixture(),a=f.create().body,b=f.join(a.room).body;assert.equal(f.poll(a.room,a.token,0,1).status,200);f.tick(250);let snap=f.poll(a.room,a.token,1,1).body.state;assert.ok(snap.players[0].x>220);assert.equal(snap.players[1].x,740);assert.equal(f.store.handle({action:'poll',room:a.room,seq:2,x:0,y:0,dodge:false,score:9999},a.token).status,400);assert.equal(f.poll(a.room,a.token,2,10).status,400);f.tick(250);assert.equal(f.poll(a.room,a.token,1).status,409)});
test('dash applies server-side cooldown and polling rate bound',()=>{const f=fixture(),a=f.create().body;f.join(a.room);assert.equal(f.poll(a.room,a.token,0,1,0,true).status,200);assert.equal(f.poll(a.room,a.token,1,1).status,429);f.tick(250);assert.ok(f.poll(a.room,a.token,1,1).body.state.players[0].cooldown>2)});
test('disconnect expires match and no ambient scoring after disconnect',()=>{const f=fixture(),a=f.create().body;f.join(a.room);f.tick(13000);let s=f.poll(a.room,a.token,0).body.state;assert.equal(s.phase,'disconnected');f.tick(31000);assert.equal(f.poll(a.room,a.token,1).status,404)});
test('leave explicitly ends match for the other player',()=>{const f=fixture(),a=f.create().body,b=f.join(a.room).body;assert.equal(f.store.handle({action:'leave',room:a.room},a.token).body.state.phase,'disconnected');assert.equal(f.poll(a.room,b.token,0).body.state.phase,'disconnected')});
test('sixty second wall time match ends with both connected',()=>{const f=fixture(),a=f.create().body,b=f.join(a.room).body;let s;for(let i=0;i<=240;i++){f.poll(a.room,a.token,i);s=f.poll(a.room,b.token,i).body.state;f.tick(250)}assert.equal(s.phase,'finished');assert.equal(s.time,0)});
test('room capacity and waiting expiry bounded',()=>{const f=fixture();for(let i=0;i<CAPACITY;i++){assert.equal(f.create().status,200);f.tick(10001/4+1)}assert.equal(f.create().status,503);f.tick(180001);assert.equal(f.create().status,200)});
test('HTTP disabled default, strict allowed origin, size and malformed',async()=>{const host='https://lityfied.com/api/aura-room',req=(origin,body,headers={})=>new Request(host,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body});assert.equal((await createAuraHandler()(req('https://lityfied.com','{}'))).status,503);const h=createAuraHandler({enabled:()=>true});assert.equal((await h(req('https://evil.test','{"action":"create"}'))).status,403);assert.equal((await h(req('https://lityfied.com','x'.repeat(1025)))).status,413);assert.equal((await h(req('https://lityfied.com','x'))).status,400);const res=await h(req('https://lityfied.com','{"action":"create"}'));assert.equal(res.status,200);assert.match(res.headers.get('cache-control'),/no-store/)});


test('slow polls preserve fresh interval movement but stop at input expiry and resume safely',()=>{
 const f=fixture(),a=f.create().body,b=f.join(a.room).body;
 assert.equal(f.poll(a.room,a.token,0,1).status,200);
 f.tick(1000);
 // Previously the entire valid prior interval was discarded when observed late.
 const slow=f.poll(a.room,b.token,0).body.state.players[0].x;
 assert.ok(slow>220+50 && slow<=220+73);
 f.tick(250);assert.equal(f.poll(a.room,b.token,1).body.state.players[0].x,slow,'expired movement stops');
 f.tick(250);assert.equal(f.poll(a.room,a.token,1,1).body.state.players[0].x,slow,'old input not replayed on update');
 f.tick(250);assert.ok(f.poll(a.room,b.token,2).body.state.players[0].x>slow+25);
});
