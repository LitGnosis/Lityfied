import assert from 'node:assert/strict';
import test from 'node:test';
import { start, step, powered } from '../public/games/lantern-fork-last-crossing/engine.mjs';
const fixtures = {"beacon":["down","left","down","right","right","up","interact","up","right","right","right","right","up","up","right","right","interact","left","down","down","left","left","left","up","up","left","interact","down","down","right","right","right","right","right","down","down","right","right","interact","up","right","interact","up","up","up","interact"],"solo-ferry":["down","down","down","down","right","right","right","right","right","down","down","right","right","right","right","interact"],"shared-ferry":["right","right","right","right","right","right","right","down","right","right","right","interact","down","down","down","down","down","left","interact"],"lost":["right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left","right","left"]};
for (const [ending, moves] of Object.entries(fixtures)) {
  test('reachable result: '+ending, () => {
    const s=moves.reduce(step,start());
    assert.equal(s.outcome,ending);
    if(ending==='beacon'){ assert.ok(powered(s)); assert.equal(s.rescued,true); assert.deepEqual(s.locks,['2','1','3']); }
    if(ending==='lost'){ assert.equal(s.lantern,0); assert.equal(step(s,'interact'),s); assert.equal(start().lantern,38); }
  });
}
