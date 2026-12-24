import test from 'node:test';
import assert from 'node:assert/strict';
import { seekBy, mountTheater } from '../public/universe/watch-app/theater.mjs';

test('theater seek is bounded by actual media duration and never invents timestamps', () => {
  const video={duration:34,currentTime:4,readyState:4};
  assert.ok(seekBy(video,-10));assert.equal(video.currentTime,0);
  assert.ok(seekBy(video,10));assert.equal(video.currentTime,10);
  video.currentTime=30;assert.ok(seekBy(video,10));assert.equal(video.currentTime,34);
  for(const bad of [NaN,Infinity])assert.equal(seekBy(video,bad),false);
  assert.equal(seekBy({duration:Infinity,currentTime:2,readyState:4},10),false);
  assert.equal(seekBy({duration:34,currentTime:2,readyState:0},10),false);
});

test('malicious injection of adult markup into family/other routes remains inert',()=>{
  for(const pathname of ['/watch/kids','/universe/glowville-lanterns.html','/watch/creators','/watch/live','/watch/party']) {
    const doc={getElementById(){assert.fail('must not inspect or mount theater outside Watch')}};
    assert.equal(mountTheater(doc,{location:{pathname}}),null);
  }
  assert.equal(mountTheater({getElementById:()=>null},{location:{pathname:'/watch'}}),null);
});
