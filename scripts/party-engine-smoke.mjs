import assert from 'node:assert/strict';
import * as e from '../public/games/break-the-illusion-party/deck.mjs';
assert.equal(e.create(['Same','same','Z']),null);
assert.equal(e.create(['A','B']),null);
assert.equal(e.cards.length,12);
for(let n=3;n<=6;n++){
 const g=e.create(Array.from({length:n},(_,i)=>'Person '+i));
 for(let r=0;r<g.rounds;r++){
  assert.equal(e.host(g),r%n);assert.equal(e.card(g).kind,r%2?'Perspective':'Truth');
  assert.equal(e.seal(g,'a'),false);g.phase='host-ballot';assert(e.seal(g,'a'));
  assert(e.startBallots(g));assert(!e.reveal(g));
  for(let turn=0;turn<n-1;turn++){
   const i=g.active,nominee=(i+1)%n;g.phase='voter-ballot';
   assert(!e.vote(g,i,'b','a',i));
   assert(e.vote(g,i,'b','a',nominee));
  }
  assert(!e.proceed(g));assert.equal(g.phase,'sealed');assert(e.reveal(g));
  assert.equal(g.last.outside,n-1);assert.equal(g.votes.length,0);assert.equal(g.secret,null);
  assert.equal(g.last.delta.reduce((a,b)=>a+b,0),3*(n-1)+Math.min(n-1,2));
  assert(e.proceed(g));
 }
 assert.equal(g.phase,'finished');assert(e.winners(g).length>=1);
 console.log(n+' seats · '+g.rounds+' rounds · full voting, valid scores, order and result');
}
