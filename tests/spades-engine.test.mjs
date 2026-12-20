import assert from 'node:assert/strict';
import test from 'node:test';
import {deal,bid,legal,play,finishTrick,cpuBid,cpuCard,scoreHand,winner} from '../public/games/lit-gnosis-spades/engine.mjs';
const rand=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
test('52 unique selected cards, four hands of 13, rotated dealer and bidding order',()=>{
 const s=deal(rand(11),1);
 assert.equal(new Set(s.hands.flat().map(x=>x.id)).size,52);assert.deepEqual(s.hands.map(x=>x.length),[13,13,13,13]);
 assert.equal(s.turn,2);assert.equal(bid(s,1,2),false);
 for(const i of [2,3,0,1])assert.equal(bid(s,i,3),true);
 assert.equal(s.turn,2);assert.equal(s.phase,'play');
});
test('must follow suit; unbroken trump cannot lead with non-trump available',()=>{
 const s=deal(rand(921),3);for(let i=0;i<4;i++)bid(s,i,3);
 const trump=s.hands[0].find(c=>c.suit===0),non=s.hands[0].find(c=>c.suit!==0);
 assert.equal(play(s,0,trump.id),false);assert.equal(play(s,0,non.id),true);
 assert.ok(s.hands[1].some(c=>c.suit===non.suit));
 assert.ok(legal(s,1).every(c=>c.suit===non.suit));
 assert.equal(winner([{seat:0,card:{suit:1,rank:1}},{seat:1,card:{suit:2,rank:1}},{seat:2,card:{suit:0,rank:2}},{seat:3,card:{suit:1,rank:13}}]),2);
 assert.equal(winner([{seat:0,card:{suit:1,rank:2}},{seat:1,card:{suit:2,rank:1}}]),0);
 assert.equal(winner([{seat:0,card:{suit:0,rank:13}},{seat:1,card:{suit:0,rank:1}}]),1);
});
test('contracts, nil success/failure, overtricks and ten-bag carry',()=>{
 const valid=scoreHand([0,4,4,3],[0,3,6,4],[100,90],[9,2]);
 assert.deepEqual(valid.map(x=>[x.active,x.nil,x.newBags,x.penalty,x.score,x.bags]),[[6,100,2,100,142,1],[7,0,0,0,160,2]]);
 const lost=scoreHand([0,4,3,3],[2,5,2,4],[130,0],[9,0]);
 assert.deepEqual(lost.map(x=>[x.active,x.nil,x.newBags,x.penalty,x.score,x.bags]),[[2,-100,2,100,-100,1],[9,0,2,0,72,2]]);
});
test('simulated 100 seeded complete hands use valid CPU plays, exactly 13 tricks and correct deal rotation',()=>{
 for(let k=0;k<100;k++){
  const s=deal(rand(k),k%4);for(let i=0;i<4;i++){const seat=s.turn;assert.ok(bid(s,seat,cpuBid(s.hands[seat])));}
  for(let i=0;i<52;i++){
   const seat=s.turn, next=cpuCard(s,seat);assert.ok(next);
   assert.ok(play(s,seat,next.id));if(s.phase==='trick')assert.ok(finishTrick(s));
  }
  assert.equal(s.tricks,13);assert.equal(s.counts.reduce((a,b)=>a+b,0),13);
  assert.ok(s.hands.every(hand=>hand.length===0));assert.ok(['round','match'].includes(s.phase));
 }
});
