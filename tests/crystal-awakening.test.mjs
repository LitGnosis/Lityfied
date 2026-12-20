import test from 'node:test';
import assert from 'node:assert/strict';
import {SIZE,CAMPAIGN,chooseMove,goalProgress,legalMoves,move,startLevel} from '../public/games/crystal-awakening/engine.mjs';
test('an unchanged friendly start, a real swap, and invalid moves are free',()=>{
 const s=startLevel(1);
 assert.deepEqual(s,startLevel(1)); assert.equal(s.board.length,49); assert.ok(legalMoves(s.board).length>0);
 assert.equal(move(s,0,48).valid,false); assert.equal(move(s,0,48).state,s);
 assert.equal(move(s,-1,0).valid,false); assert.equal(move(s,0,1.5).valid,false);
 const m=chooseMove(s), r=move(s,...m);
 assert.equal(r.valid,true);assert.equal(r.state.moves,s.moves-1);assert.ok(r.chain>=1);
 assert.ok(r.state.stats.score>0);assert.equal(s.stats.score,0);
});
test('row prisms are made, chained specials ignite, and a rejected match cannot break seals',()=>{
 let s=startLevel(21),seenPower=false;
 const o=move(s,0,SIZE+1);
 assert.deepEqual(o.state.shadows,s.shadows);
 while(s.status==='playing'){
  let m=chooseMove(s);assert.ok(m);
  const r=move(s,...m);assert.ok(r.valid);
  if(r.state.stats.powers>s.stats.powers)seenPower=true;
  s=r.state;
 }
 assert.ok(seenPower);assert.equal(s.status,'won');
 assert.equal(s.shadows.length,0);
});
test('a losing final turn stops play without corrupting the board',()=>{
 const s=startLevel(30);
 const r=move({...s,moves:1},...chooseMove(s));
 assert.equal(r.state.status,'lost');assert.equal(r.state.moves,0);
 assert.equal(move(r.state,0,1).valid,false);
});
test('all 30 seeded starts have a playable, deterministic winning path within the displayed move budget',()=>{
 assert.equal(CAMPAIGN.length,30);
 for (const level of CAMPAIGN){
  let s=startLevel(level.id),turns=0;
  while(s.status==='playing'){
   const next=chooseMove(s);
   assert.ok(next,'Gate '+level.id+' must have playable moves');
   const r=move(s,...next);
   assert.ok(r.valid,'Gate '+level.id+' witness must be legal');
   s=r.state;turns++;
   assert.ok(s.board.length===49&&s.board.every(t=>t&&t.color>=0&&t.color<level.palette));
   assert.ok(turns<=level.moves,'Gate '+level.id+' playable count');
  }
  assert.equal(s.status,'won','Gate '+level.id+' should be solvable');
  for (const g of goalProgress(s))assert.ok(g.value>=g.target,'Gate '+level.id+' reaches '+g.label);
 }
});
