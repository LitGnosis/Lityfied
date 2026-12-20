import assert from 'node:assert/strict';
import {DEAL_COUNT,deal,canMove,move,draw,hint,isWon,sourceCards} from '../public/games/lit-gnosis-solitaire/engine.mjs';
const p=(zone,pile,index=-1)=>({zone,pile,index});
const signatures=new Set();
for(let n=1;n<=DEAL_COUNT;n++){
 let {state,proof}=deal(n);
 assert.equal(state.stock.length,24);assert.equal(state.tableau.flat().length,28);
 assert.deepEqual(state.tableau.map(c=>c.length),[1,2,3,4,5,6,7]);
 assert.ok(state.tableau.every(c=>c.filter(x=>x.up).length===1&&c.at(-1).up));
 assert.equal(new Set([...state.stock,...state.tableau.flat()].map(c=>c.id)).size,52);
 signatures.add(JSON.stringify([...state.stock,...state.tableau.flat()].map(c=>c.id)));
 for(const step of proof){
  let from;
  if(step.source===7){const before=state;state=draw(state);assert.equal(before.stock.length,state.stock.length+1);from=p('waste',0,state.waste.length-1);}
  else from=p('tableau',step.source,state.tableau[step.source].length-1);
  const to=p('foundation',step.suit),old=state;
  assert.ok(canMove(state,from,to),`Invalid witness on deal ${n} step ${JSON.stringify(step)}`);
  const suggestion=hint(state);
  assert.ok(suggestion&&(suggestion.draw||canMove(state,suggestion.from,suggestion.to)));
  state=move(state,from,to);assert.notEqual(state,old);
 }
 assert.ok(isWon(state));assert.equal(state.score,625);assert.equal(state.moves,76);
 assert.equal(hint(state),null);
}
assert.equal(signatures.size,DEAL_COUNT);
assert.throws(()=>deal(0),RangeError);
const s=deal(12).state;let o=s;
for(let i=0;i<24;i++)o=draw(o);
assert.deepEqual(o.waste.map(c=>c.id),s.stock.map(c=>c.id).reverse());
const recycled=draw(o);
assert.deepEqual(recycled.stock,s.stock);assert.deepEqual(recycled.waste,[]);assert.equal(recycled.score,-5);
const c=(rank,suit,up=true)=>({id:suit*13+rank-1,rank,suit,up});
const x={...s,waste:[c(10,0),c(12,3)],foundation:[[c(1,0)],[],[],[]],tableau:[[c(8,2,false),c(13,0)],[c(13,2)],[c(13,1)],[],[c(1,1)],[],[]]};
assert.equal(sourceCards(x,p('tableau',0,0)).length,0);
assert.equal(sourceCards(x,p('waste',0,0)).length,0);
assert.ok(!canMove(x,p('waste',0,1),p('tableau',3))); // only Kings fill empty columns
assert.ok(!canMove(x,p('waste',0,1),p('tableau',2))); // red to red forbidden
assert.ok(canMove(x,p('waste',0,1),p('tableau',1))); // red queen on black king
assert.ok(!canMove(x,p('tableau',4,0),p('foundation',2)));
assert.ok(canMove(x,p('tableau',4,0),p('foundation',1)));
assert.ok(canMove(x,p('tableau',0,1),p('tableau',3)));
const flipped=move(x,p('tableau',0,1),p('tableau',3));
assert.deepEqual(flipped.tableau[0],[c(8,2)]);assert.equal(x.tableau[0][0].up,false);
assert.equal(flipped.score,5);
console.log(`Solitaire: ${DEAL_COUNT} distinct deals replayed to a complete win; rules, immutability, hints, scoring, and stock recycle verified.`);
