import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DISCOVERY_FORMATS,WATCH_DISCOVERY,searchWatchDiscovery} from '../public/universe/watch-app/discovery-catalog.mjs';
import {VIDEO} from '../public/universe/watch-app/longform-catalog.mjs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('all thirteen existing reviewed shelves have unique first-party deep links',()=>{
 assert.equal(WATCH_DISCOVERY.length,13);
 assert.equal(new Set(WATCH_DISCOVERY.map(t=>t.id)).size,13);
 assert.equal(new Set(WATCH_DISCOVERY.map(t=>t.href)).size,13);
 assert.ok(WATCH_DISCOVERY.every(t=>Object.hasOwn(DISCOVERY_FORMATS,t.category)&&/^\/(?!\/)/.test(t.href)));
 assert.deepEqual(WATCH_DISCOVERY.filter(t=>t.category==='visualization').map(({id,title,href})=>({id,title,href})),VIDEO.map(({id,title,href})=>({id,title,href})));
 assert.equal(WATCH_DISCOVERY.filter(t=>t.category==='interview').length,6);
 assert.equal(WATCH_DISCOVERY.filter(t=>t.category==='wisdom').length,2);
 assert.equal(WATCH_DISCOVERY.filter(t=>t.category==='open-science').length,2);
 const rails=read('../public/universe/watch-app/rails.mjs');
 for(const t of WATCH_DISCOVERY.filter(t=>t.category!=='visualization')){
  assert.ok(rails.includes(t.id),t.id);assert.ok(rails.includes(t.title),t.title);
 }
});
test('real existing names, categories and speakers match case-insensitively',()=>{
 assert.deepEqual(searchWatchDiscovery('Donald Hoffman').map(t=>t.href),['/watch/mindset#donald-hoffman']);
 assert.deepEqual(searchWatchDiscovery('JÁMES ALLEN').map(t=>t.href),['/watch/wisdom#james-allen']);
 assert.deepEqual(searchWatchDiscovery('body physiology').map(t=>t.id),['hans-clevers']);
 assert.equal(searchWatchDiscovery('Cosmic Cycles').length,3);
 assert.equal(searchWatchDiscovery('educational interviews').length,6);
 assert.equal(searchWatchDiscovery('').length,13);
 assert.equal(searchWatchDiscovery('unreleased franchise').length,0);
 assert.equal(searchWatchDiscovery('<script>').length,0);
});
test('Search and local opt-in My List use the same catalog without new storage keys',()=>{
 const shell=read('../public/universe/watch-app/shell.mjs');
 const watchlist=read('../public/universe/screening-watchlist.js');
 assert.match(shell,/searchWatchDiscovery\(query\.value\)/);
 assert.match(shell,/results\.every\(row=>row\.category==='visualization'/);
 assert.match(watchlist,/import\('\.\/watch-app\/discovery-catalog\.mjs'\)/);
 assert.match(watchlist,/lityfied\.watchlist\.v1/);
 assert.match(watchlist,/if\(!enabled\)return true/);
 assert.match(watchlist,/unavailable\.clear\(\)/);
 assert.match(watchlist,/localStorage\.removeItem\(key\)/);
});
