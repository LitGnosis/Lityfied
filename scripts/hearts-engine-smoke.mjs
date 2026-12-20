import assert from 'node:assert/strict';
import * as e from '../public/games/lit-gnosis-hearts/engine.mjs';
let seed=592332;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
let total=0;
for(let i=0;i<100;i++){
 let g=e.create(100,random);
 for(let n=0;g.phase!=='finished';n++){
  assert(n<50,'game must score out');
  assert.equal(e.directions[g.rotation],['left','right','across','hold'][(g.number-1)%4]);
  if(g.phase==='pass'){
   const hands=g.hands.map(h=>h.slice()), selections=g.hands.map(e.pass);
   assert(!e.exchange(g,[[1,1,1],...selections.slice(1)]));
   assert(e.exchange(g,selections));assert.equal(new Set(g.hands.flat()).size,52);
   for(let p=0;p<4;p++){
    const from=(p+4-[1,3,2][g.rotation])%4;
    assert(selections[from].every(c=>!hands[p].includes(c)&&g.hands[p].includes(c)));
   }
  }
  assert.deepEqual(e.legal(g,g.turn),[27]);
  for(let j=0;j<13;j++){for(let a=0;a<4;a++){assert(e.play(g,g.turn,e.bot(g,g.turn)))}assert(e.settle(g))}
  assert.equal(g.taken.flat().length,52);
  assert.equal(g.delta.reduce((a,b)=>a+b),g.moon<0?26:78);
  total++;
  if(g.phase==='result')g=e.round(g,random);else assert(g.totals.some(x=>x>=100));
 }
}
assert.deepEqual(e.score([[11,...Array.from({length:13},(_,i)=>i+13)],[],[],[]]),{delta:[0,26,26,26],moon:0});
assert.deepEqual(e.legal({phase:'play',turn:0,hands:[[11,13,39]],completed:0,trick:[{card:27}]} ,0),[39]);
assert.deepEqual(e.legal({phase:'play',turn:0,hands:[[11,13]],completed:0,trick:[{card:27}]} ,0),[11,13]);
assert.deepEqual(e.legal({phase:'play',turn:0,hands:[[13,39]],completed:2,broken:false,trick:[]} ,0),[39]);
assert.deepEqual(e.legal({phase:'play',turn:0,hands:[[13]],completed:2,broken:false,trick:[]} ,0),[13]);
console.log('100 complete seeded matches, '+total+' rounds; pass direction, first trick restrictions, unbroken hearts, forced hearts and shoot-the-moon scoring verified.');
