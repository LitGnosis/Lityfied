import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleProject,validateProject,parseProject,prompts,captions} from '../public/creator-lab/story-director-core.mjs';
test('original 30-second sample continuity, silence gap, and caption handoff',()=>{
 const p=sampleProject();assert.equal(p.shots.reduce((n,s)=>n+s.duration,0),30);
 const out=prompts(p);assert.equal(out.length,6);assert(out[0].includes('Charcoal blazer'));assert(out[3].includes('Charcoal blazer'));assert(!out[3].includes('Navy suit'));assert(!out[3].includes(p.shots[3].dialogue));
 const s=captions(p);assert.match(s,/00:00:15,000 --> 00:00:20,000/);assert.doesNotMatch(s,/00:00:10,000 -->/);
});
test('stable identity and ordered scenes restore, reject malformed or oversized projects',()=>{
 const p=sampleProject();p.shots.reverse();assert.deepEqual(parseProject(JSON.stringify(p)),p);assert.match(prompts(p)[0],/hallway/);
 p.shots[0].speaker='missing';assert.throws(()=>validateProject(p),/cast/);assert.throws(()=>parseProject('x'.repeat(65537)),/64 KiB/);
 const dup=sampleProject();dup.cast[1].id=dup.cast[0].id;assert.throws(()=>validateProject(dup),/Duplicate/);
 const time=sampleProject();time.shots[0].duration=6;assert.throws(()=>validateProject(time),/duration/);
 const bad=sampleProject();bad.shots[0].dialogue='x\n00:01:00,000';assert.throws(()=>validateProject(bad),/text/);
});
