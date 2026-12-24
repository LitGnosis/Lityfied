import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import core from '../public/universe/shorts-core.js';
const {titles,get,adjacent,countdown,position,readPlace,swipeDelta,PLACE_KEY,MAX_AGE}=core;
test('only the two reviewed published shorts appear; no fictitious episodes',()=>{
 assert.deepEqual(titles.map(t=>t.id),['borrowed-door','vespera-seventh-window']);
 assert.equal(get('unknown'),titles[0]);assert.equal(get('vespera-seventh-window'),titles[1]);
 assert.equal(adjacent(titles[0].id,1),titles[1]);assert.equal(adjacent(titles[1].id,-1),titles[0]);
 assert.equal(adjacent(titles[1].id,1),null);assert.equal(adjacent(titles[0].id,-1),null);
 assert.ok(titles.every(t=>t.duration<=60&&t.mp4.startsWith('/universe/')&&t.en.endsWith('.vtt')&&t.es.endsWith('.vtt')));
 assert.equal(titles[0].manifest,'/universe/hls/borrowed-door/master.m3u8');assert.equal(titles[1].manifest,undefined);
});
test('countdown ends after three seconds, with no infinite rollover',()=>{
 assert.equal(countdown(3000,0),3);assert.equal(countdown(3000,1001),2);assert.equal(countdown(3000,2999),1);assert.equal(countdown(3000,3000),0);assert.equal(countdown(3000,4500),0);
});
test('shorts are deliberately withheld from public streaming while private original logic is retained',async()=>{
 const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
 const [html,cfg,hub,proxy]=await Promise.all(['public/universe/shorts.html','next.config.ts','public/universe/tv.html','proxy.ts'].map(read));
 assert.match(html,/Shorts are withheld from streaming/);assert.doesNotMatch(html,/<video|<iframe|<script|\.mp4|\.m3u8/);
 assert.match(cfg,/source: '\/watch\/shorts', destination: '\/universe\/shorts.html'/);
 assert.doesNotMatch(hub,/href="\/watch\/shorts"/);
 assert.match(proxy,/withdrawnWatch/);assert.match(proxy,/the-borrowed-door\.mp4/);assert.match(proxy,/status: 410/);
 assert.match(hub,/href="\/watch\/kids"/);
});

test('device-only memory bounds & expiry; swipe direction and thresholds',()=>{
 const at=Date.UTC(2026,11,24);
 assert.equal(PLACE_KEY,'lityfied-short-place-v1');
 assert.deepEqual(readPlace(null,at),{enabled:false,place:null});
 assert.deepEqual(readPlace({enabled:true,place:{id:'borrowed-door',second:8,updatedAt:at}},at),{enabled:true,place:{id:'borrowed-door',second:8,updatedAt:at}});
 for(const id of ['unknown','/family/abc'])assert.equal(position(id,8,at,at),null);
 assert.equal(position('borrowed-door',33,at,at),null);
 assert.equal(position('borrowed-door',2,at,at),null);
 assert.equal(position('borrowed-door',8,at-MAX_AGE-1,at),null);
 assert.equal(swipeDelta(-100,5),1);assert.equal(swipeDelta(10,-100),1);
 assert.equal(swipeDelta(100,5),-1);assert.equal(swipeDelta(10,100),-1);
 assert.equal(swipeDelta(20,10),0);assert.equal(swipeDelta(90,90),0);
});
