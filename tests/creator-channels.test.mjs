import test from 'node:test';import assert from 'node:assert/strict';import {normalizeEntry,mergeEntries,serializeChannel,parseM3U,parseManifest,parseFeed} from '../public/universe/creator-channel-core.mjs';
const entry={kind:'video',title:'Video',url:'https://media.public-site.com/a.mp4'};
test('direct media format and canonical YouTube playlist validation',()=>{
  assert.deepEqual(normalizeEntry(entry),entry);
  assert.equal(normalizeEntry({kind:'playlist',title:'Series',url:'https://m.youtube.com/playlist?list=PL1234567890'}).url,'https://www.youtube.com/playlist?list=PL1234567890');
  for(const url of ['http://media.public-site.com/a.mp4','https://127.1/a.mp4','https://[::1]/a.mp4','https://localhost/a.mp4','https://server.internal/a.mp4','https://foo.local/a.mp4','https://user:pass@media.public-site.com/a.mp4','https://media.public-site.com:8080/a.mp4','https://media.public-site.com/a.mp4?token=secret','https://media.public-site.com/a.mp4#private','https://media.public-site.com/a.html','javascript:alert(1)','https://2130706433/a.mp4','https://0x7f000001/a.mp4'])assert.throws(()=>normalizeEntry({...entry,url}),undefined,url);
  assert.throws(()=>normalizeEntry({kind:'playlist',title:'Bad',url:'https://media.public-site.com/playlist?list=PL1234567890'}));
  assert.throws(()=>normalizeEntry({kind:'playlist',title:'Bad',url:'https://www.youtube.com/playlist?list=PL1234567890&index=2'}));
});
test('deduplication, capacity and private export reimport',()=>{
  const result=mergeEntries([], [entry,entry,{...entry,url:'http://localhost/a.mp4'}]);
  assert.deepEqual([result.added,result.rejected,result.duplicate],[1,1,1]);
  const data=JSON.parse(serializeChannel('Draft',result.entries));
  assert.equal(data.status,'private-draft');assert.deepEqual(parseManifest(JSON.stringify(data)),{name:'Draft',entries:[entry]});
  assert.equal(mergeEntries([],Array.from({length:101},(_,i)=>({...entry,url:'https://media.public-site.com/'+i+'.mp4'}))).entries.length,100);
});
test('extended M3U permits channel source references but rejects media manifests',()=>{
 const parsed=parseM3U('#EXTM3U\n#EXTINF:1,Example video\nhttps://media.public-site.com/a.mp4\n#EXTINF:2,Example live\nhttps://media.public-site.com/live.m3u8\n');
 assert.deepEqual(mergeEntries([],parsed.entries).entries.map(e=>e.kind),['video','stream']);
 assert.throws(()=>parseM3U('#EXTM3U\n#EXT-X-TARGETDURATION:10\nhttps://media.public-site.com/segment.ts'));
});
test('reject dangerous XML declarations before invoking parser',()=>{
 for(const input of ['<!DOCTYPE rss SYSTEM "https://bad.example/"><rss/>','<!ENTITY secret SYSTEM "https://bad.example/">','<?xml-stylesheet href="https://bad.example/"?><rss/>'])assert.throws(()=>parseFeed(input,class{constructor(){assert.fail('Parser must not run')}}));
});
