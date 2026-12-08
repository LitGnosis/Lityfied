const test=require('node:test'),assert=require('node:assert/strict');
const w=require('../public/creator-lab/writing-core.js');
test('chapter headings and runtime',()=>{const p=w.plan('Chapter 1\nHello world.\nChapter 2\nThree more words.',150);assert.equal(p.words,5);assert.equal(p.chapters.length,2);assert.equal(p.estimatedSeconds,2)});
test('split does not drop text or cut surrogate pair',()=>{const s='a'.repeat(3999)+'😀'+'b'.repeat(8000);const chunks=w.split(s);assert.equal(chunks.join(''),s);assert.ok(chunks.every(c=>c.length<=4000&&!/[\uD800-\uDBFF]$/.test(c)))});
test('empty input',()=>assert.deepEqual(w.plan(' \n').chapters,[]));
