import test from 'node:test';
import assert from 'node:assert/strict';
import { validateNotes, localWritingStatus } from './writing.js';
test('validates genuine user supplied notes and query bounds',()=>{
 assert.deepEqual(validateNotes(' first \r\n\n second ','search'),['first','second']);
 for(const [raw,q] of [['','x'],['note',''],['x'.repeat(501),'q'],[Array(25).fill('x').join('\n'),'q'],['note','x'.repeat(401)]]) assert.throws(()=>validateNotes(raw,q));
});
test('unverified provider inference remains disabled by default',()=>{
 assert.equal(localWritingStatus.writing,false); assert.equal(localWritingStatus.search,false);
});
