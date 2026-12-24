import test from 'node:test';import assert from 'node:assert/strict';
import {createWatchPartyStore,TITLES,PARTY_TTL_MS,PARTY_WAIT_MS,PARTY_IDLE_MS,PARTY_CAPACITY} from '../lib/watch-party.mjs';
import {createWatchPartyHandler} from '../lib/watch-party-http.mjs';
function fixture(){let now=100000;const store=createWatchPartyStore({clock:()=>now});const create=title=>store.handle({action:'create',title});return{store,tick:n=>now+=n,create,join:room=>store.handle({action:'join',room}),poll:(r,t,seq)=>store.handle({action:'poll',room:r,seq},t),control:(r,t,seq,op,position)=>store.handle({action:'control',room:r,seq,op,...(op==='seek'?{position}:{})},t)}}
test('only released titles with bounded high entropy invitation and independent private bearer seats',()=>{
 const f=fixture();assert.equal(f.create("programming-episode-one").status,400);assert.equal(Object.keys(TITLES).length,2);assert.equal(f.create('https://external.test/movie').status,400);assert.equal(f.create('family').status,400);
 const a=f.create('borrowed-door').body,b=f.join(a.room).body;
 assert.match(a.room,/^[A-Za-z0-9_-]{24}$/);assert.match(a.token,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(a.token,b.token);
 assert.equal(a.state.role,'host');assert.equal(b.state.role,'guest');assert.equal(b.state.title,'borrowed-door');assert.equal(b.state.duration,34);
 assert.equal(f.join(a.room).status,404);assert.equal(f.poll(a.room,'A'.repeat(43),0).status,404);assert.doesNotMatch(JSON.stringify(b.state),new RegExp(a.token));assert.ok(!JSON.stringify(b.state).includes(a.room));
});
test('strict request fields and guest cannot control host timeline',()=>{
 const f=fixture();assert.equal(f.store.handle({action:'create',title:'borrowed-door',email:'nobody@example.test'}).status,400);
 const a=f.create('borrowed-door').body,b=f.join(a.room).body;assert.equal(f.control(a.room,b.token,0,'play').status,403);
 for(const value of [-1,35,NaN,Infinity,'5'])assert.equal(f.control(a.room,a.token,0,'seek',value).status,400);
 assert.equal(f.store.handle({action:'control',room:a.room,seq:0,op:'play',url:'https://example.test'},a.token).status,400);
});
test('host play/pause/seek update a real server clock and guest observes identical revision',()=>{
 const f=fixture(),a=f.create('borrowed-door').body;assert.equal(f.control(a.room,a.token,0,'play').status,409);f.tick(300);
 const b=f.join(a.room).body;const p=f.control(a.room,a.token,1,'play').body.state;
 assert.equal(p.playing,true);assert.equal(p.position,0);
 f.tick(2000);
 const g=f.poll(a.room,b.token,0).body.state;assert.equal(g.position,2);assert.equal(g.revision,p.revision);
 const paused=f.control(a.room,a.token,2,'pause').body.state;assert.equal(paused.playing,false);assert.equal(paused.position,2);
 f.tick(3000);assert.equal(f.poll(a.room,b.token,1).body.state.position,2);
 const seek=f.control(a.room,a.token,3,'seek',15).body.state;assert.equal(seek.position,15);assert.equal(seek.playing,false);
 f.tick(300);const again=f.control(a.room,a.token,4,'play').body.state;assert.equal(again.position,15);
 f.tick(1000);assert.equal(f.poll(a.room,b.token,2).body.state.position,16);
 f.tick(300);assert.equal(f.control(a.room,a.token,5,'seek',34).body.state.playing,false);
 f.tick(300);assert.equal(f.control(a.room,a.token,6,'play').body.state.position,0);
});
test('rate limit, duplicate/out-of-order sequences never apply an old seek',()=>{
 const f=fixture(),a=f.create('borrowed-door').body;f.join(a.room);assert.equal(f.control(a.room,a.token,0,'seek',10).status,200);
 assert.equal(f.control(a.room,a.token,1,'seek',20).status,429);
 f.tick(300);assert.equal(f.control(a.room,a.token,0,'seek',1).status,409);
 assert.equal(f.poll(a.room,a.token,1).body.state.position,10);
});
test('waiting, active idle, expiry, capacity and explicit leave are bounded',()=>{
 let f=fixture(),a=f.create('borrowed-door').body;f.tick(PARTY_WAIT_MS+1);assert.equal(f.join(a.room).status,404);
 f=fixture();a=f.create('borrowed-door').body;let b=f.join(a.room).body;f.control(a.room,a.token,0,'play');f.tick(PARTY_IDLE_MS+1);
 assert.equal(f.poll(a.room,b.token,0).body.state.phase,'closed');assert.equal(f.poll(a.room,a.token,1).body.state.playing,false);
 f=fixture();a=f.create('borrowed-door').body;b=f.join(a.room).body;assert.equal(f.store.handle({action:'leave',room:a.room},b.token).body.state.phase,'closed');assert.equal(f.poll(a.room,a.token,0).body.state.phase,'closed');
 f.tick(PARTY_TTL_MS+1);assert.equal(f.poll(a.room,a.token,1).status,404);
 f=fixture();for(let i=0;i<PARTY_CAPACITY;i++){assert.equal(f.create('borrowed-door').status,200);f.tick(2600)}assert.equal(f.create('borrowed-door').status,503);
});
test('feature disabled by default; exact origin, JSON, byte limits, no-store and no ambient session',async()=>{
 const u='https://lityfied.com/api/watch-party',req=(body,origin='https://lityfied.com')=>new Request(u,{method:'POST',headers:{origin,'content-type':'application/json'},body});
 assert.equal((await createWatchPartyHandler()(req('{"action":"status"}'))).status,503);
 const h=createWatchPartyHandler({enabled:()=>true});assert.equal((await h(req('{"action":"status"}','https://evil.test'))).status,403);
 assert.equal((await h(req('x'.repeat(1025)))).status,413);assert.equal((await h(req('x'))).status,400);
 const r=await h(req('{"action":"status"}'));assert.equal(r.status,200);assert.deepEqual(await r.json(),{available:true});assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.headers.has('set-cookie'),false);
});

test('join attempts bounded globally and natural film end freezes shared clock',()=>{
 let f=fixture();for(let i=0;i<24;i++)assert.equal(f.join('A'.repeat(24)).status,404);
 assert.equal(f.join('A'.repeat(24)).status,429);f.tick(10000);assert.equal(f.join('A'.repeat(24)).status,404);
 f=fixture();const a=f.create('borrowed-door').body,b=f.join(a.room).body;
 f.control(a.room,a.token,0,'seek',33);f.tick(300);f.control(a.room,a.token,1,'play');f.tick(1100);
 const end=f.poll(a.room,b.token,0).body.state;assert.equal(end.position,34);assert.equal(end.playing,false);f.tick(500);assert.equal(f.poll(a.room,a.token,2).body.state.position,34);
});
