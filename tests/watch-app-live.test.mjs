import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {buildGuide} from '../lib/lityfied-watch-guide.mjs';
import {validateGuide,channelAt,REFRESH_MS,MIN_REFRESH_MS,MAX_RTT_MS,MAX_AGE_MS} from '../public/universe/watch-app/live.mjs';
const epoch=Date.UTC(2026,11,24);
test('exact six scheduled channels and local poster paths, coherent UTC intervals',()=>{
 const data=validateGuide(buildGuide(epoch+21500));assert.equal(data.channels.length,6);
 assert.deepEqual(data.channels.map(c=>c.href),['/watch/live?channel=space','/watch/live?channel=interviews','/watch/live?channel=intelligence','/watch/live?channel=culture','/watch/live?channel=cosmos','/watch/live?channel=life']);
 assert.ok(data.channels.flatMap(c=>c.programs).every(p=>p.poster.startsWith('/universe/')&&!p.poster.includes('://')));
 for(const c of data.channels){
 const current=channelAt(c,data.epochMs);assert.ok(current.progress>=0&&current.progress<100);
 assert.equal(channelAt(c,current.current.start).progress,0);assert.equal(channelAt(c,current.current.end).current.title,current.next.title);
 assert.equal(channelAt(c,c.programs.at(-1).end),null);
 }
});
test('rejects fake channels, wrong titles/posters, invalid UTC and family claims',()=>{
 for(const mutate of [
  d=>{d.channels.push({id:'kids'})},d=>{d.channels[0].id='mindset'},d=>{d.channels[0].is_kids_safe=true},d=>{d.kids_catalog=true},
  d=>{d.channels[0].now_playing.title='<img onerror=alert(1)>'},d=>{d.channels[0].now_playing.poster_url='https://tracker.example/a.jpg'},
  d=>{d.channels[0].now_playing.poster_url='https://lityfied.com/universe/evil.jpg'},d=>{d.channels[0].watch_url='javascript:alert(1)'},
  d=>{d.channels[0].now_playing.duration_seconds=7},d=>{d.channels[0].up_next[0].start_utc=d.server_utc},
  d=>{d.server_utc='2026-12-24T00:00:00+00:00'},d=>{d.channels[0].silent=false},d=>{d.channels[0].now_playing.height=480}
 ]){const data=buildGuide(epoch+100);mutate(data);assert.throws(()=>validateGuide(data))}
});
test('bounded refresh, exact same-origin endpoint, no storage or dynamic HTML',async()=>{
 assert.equal(REFRESH_MS,45000);assert.equal(MIN_REFRESH_MS,10000);assert.equal(MAX_RTT_MS,4500);assert.equal(MAX_AGE_MS,120000);
 const s=await readFile(new URL('../public/universe/watch-app/live.mjs',import.meta.url),'utf8');
 assert.match(s,/fetch\('\/api\/watch\/live\/guide'/);assert.match(s,/credentials:'omit'/);assert.match(s,/redirect:'error'/);assert.match(s,/IntersectionObserver/);assert.match(s,/document\.hidden/);
 for(const forbidden of ['innerHTML','localStorage','sessionStorage','document.cookie','sendBeacon'])assert.ok(!s.includes(forbidden),forbidden);
});
