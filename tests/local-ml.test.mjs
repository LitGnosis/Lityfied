import test from 'node:test';
import assert from 'node:assert/strict';
import {models,modelSize,modelURL,validateNotes} from '../public/ai-studio/ml-models.js';
test('pinned public model manifests contain finite size and SHA256 for each resource',()=>{
 for (const model of Object.values(models)) {
  assert.equal(model.license,'Apache-2.0');
  assert.match(model.revision,/^[0-9a-f]{40}$/);
  assert.equal(new Set(model.files.map(file=>file.path.split('/').at(-1))).size,model.files.length);
  for(const f of model.files){assert.match(f.sha256,/^[a-f0-9]{64}$/);assert(f.bytes>0);assert.equal(new URL(modelURL(model,f)).origin,'https://huggingface.co');assert(modelURL(model,f).includes(model.revision))}
  assert(modelSize(model)<100_000_000);
 }
});
test('semantic note bounds and normalization',()=>{
 assert.deepEqual(validateNotes('  one\r\n\n two ','query'),['one','two']);
 for(const [raw,q] of [['','x'],['note',''],['x'.repeat(501),'q'],[Array(25).fill('x').join('\n'),'q'],['note','x'.repeat(401)]])assert.throws(()=>validateNotes(raw,q));
});
