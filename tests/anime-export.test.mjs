import test from 'node:test';import assert from 'node:assert/strict';
import {exportTimeline,MAX_EXPORT_SECONDS,recordProject} from '../public/universe/anime-studio/export.mjs';
test('bounded exact-number timeline, 1–30s scenes and 60s total maximum',()=>{
 const project={scenes:[{duration:1.1234},{duration:29.8766},{duration:29}]};
 const t=exportTimeline(project);assert.equal(t.duration,60);assert.deepEqual(t.starts.map(x=>x.start),[0,1.123,31]);assert.equal(MAX_EXPORT_SECONDS,60);
 for(const p of [{scenes:[]},{scenes:[{duration:'5'}]},{scenes:[{duration:0}]},{scenes:[{duration:31}]},{scenes:[{duration:30},{duration:30},{duration:1}]}])assert.throws(()=>exportTimeline(p));
});
test('pre-abort is rejected before any media device or canvas is touched',async()=>{
 const c=new AbortController();c.abort();await assert.rejects(recordProject({signal:c.signal}),{name:'AbortError'});
});
