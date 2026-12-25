import test from 'node:test';import assert from 'node:assert/strict';
import {isChristmasDay,mountChristmasGreeting} from '../public/universe/watch-app/christmas.mjs';
test('December 25 Central boundaries, no other days or years',()=>{
 const times=['2026-12-25T05:59:59.999Z','2026-12-25T06:00:00.000Z','2026-12-26T05:59:59.999Z','2026-12-26T06:00:00.000Z','2027-12-25T12:00:00Z'];
 assert.deepEqual(times.map(s=>isChristmasDay(Date.parse(s))),[false,true,true,false,false]);assert.equal(isChristmasDay(NaN),false);
});
test('family path refuses even to inspect the page',()=>{
 const doc={getElementById(){throw Error('family access');}};
 assert.equal(typeof mountChristmasGreeting({document:doc,pathname:'/watch/kids'}),'function');
 assert.equal(typeof mountChristmasGreeting({document:doc,pathname:'/universe/glowville-lanterns.html'}),'function');
});
