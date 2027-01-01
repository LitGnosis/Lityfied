import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DISCOVERY_FORMATS,WATCH_DISCOVERY,WATCH_INTERESTS,searchWatchDiscovery,recommendWatch,discoveryMeta} from '../public/universe/watch-app/discovery-catalog.mjs';
import {VIDEO} from '../public/universe/watch-app/longform-catalog.mjs';
import {INTERVIEWS} from '../public/universe/mindset/catalog.mjs';
import {PICK_COPY,PICK_LANGUAGES} from '../public/universe/watch-app/discovery-locales.mjs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('all 27 already published reviewed titles have unique first-party deep links',()=>{
 assert.equal(WATCH_DISCOVERY.length,27);
 assert.equal(new Set(WATCH_DISCOVERY.map(t=>t.id)).size,27);
 assert.equal(new Set(WATCH_DISCOVERY.map(t=>t.href)).size,27);
 assert.ok(WATCH_DISCOVERY.every(t=>Object.hasOwn(DISCOVERY_FORMATS,t.category)&&/^\/(?!\/)/.test(t.href)));
 assert.deepEqual(WATCH_DISCOVERY.filter(t=>t.category==='visualization').map(({id,title,href})=>({id,title,href})),VIDEO.map(({id,title,href})=>({id,title,href})));
 assert.equal(WATCH_DISCOVERY.filter(t=>t.category==='interview').length,20);
 assert.equal(WATCH_DISCOVERY.filter(t=>t.category==='wisdom').length,2);
 assert.equal(WATCH_DISCOVERY.filter(t=>t.category==='open-science').length,2);
 const rails=read('../public/universe/watch-app/rails.mjs');
 const originalIds=['james-allen','helena-blavatsky','venus','heliophysics','donald-hoffman','john-list','pascale-fung','hans-clevers','miguel-nicolelis','yoshua-bengio'];
 for(const t of WATCH_DISCOVERY.filter(t=>originalIds.includes(t.id))){assert.ok(rails.includes(t.id),t.id);assert.ok(rails.includes(t.title),t.title);}
 assert.deepEqual(WATCH_DISCOVERY.filter(t=>t.category==='interview').map(t=>t.id),INTERVIEWS.map(t=>t.id));
 const mindset=read('../public/universe/mindset.html');for(const t of INTERVIEWS)assert.ok(mindset.includes('id="'+t.id+'"'),t.id);
 for(const t of WATCH_DISCOVERY)assert.ok(Number.isFinite(t.duration)&&t.duration>0);

});
test('real existing names, categories and speakers match case-insensitively',()=>{
 assert.deepEqual(searchWatchDiscovery('Donald Hoffman').map(t=>t.href),['/watch/mindset#donald-hoffman']);
 assert.deepEqual(searchWatchDiscovery('JÁMES ALLEN').map(t=>t.href),['/watch/wisdom#james-allen']);
 assert.deepEqual(searchWatchDiscovery('body physiology').map(t=>t.id),['hans-clevers']);
 assert.equal(searchWatchDiscovery('Cosmic Cycles').length,3);
 assert.equal(searchWatchDiscovery('educational interviews').length,20);
 assert.equal(searchWatchDiscovery('').length,27);
 assert.equal(searchWatchDiscovery('unreleased franchise').length,0);
 assert.equal(searchWatchDiscovery('<script>').length,0);
});
test('Search and local opt-in My List share the reviewed catalog; recommendations use a separate explicit preference',()=>{
 const shell=read('../public/universe/watch-app/shell.mjs');
 const watchlist=read('../public/universe/screening-watchlist.js');
 assert.match(shell,/searchWatchDiscovery\(query\.value,\{format:format\.value,language:language\.value\}\)/);
 assert.match(shell,/results\.every\(row=>row\.category==='visualization'/);
 assert.match(watchlist,/import\('\.\/watch-app\/discovery-catalog\.mjs'\)/);
 assert.match(watchlist,/lityfied\.watchlist\.v1/);
 assert.match(watchlist,/if\(!enabled\)return true/);
 assert.match(watchlist,/unavailable\.clear\(\)/);
 assert.match(watchlist,/localStorage\.removeItem\(key\)/);
});

test('format and language filters use confirmed source metadata, never inferred audio',()=>{
 assert.equal(searchWatchDiscovery('',{format:'interview'}).length,20);
 assert.deepEqual(searchWatchDiscovery('',{language:'nl'}).map(t=>t.id),['hans-clevers']);
 assert.equal(searchWatchDiscovery('',{language:'en'}).length,5);
 assert.equal(searchWatchDiscovery('',{language:'en-captions'}).length,24);
 assert.equal(searchWatchDiscovery('',{language:'none'}).length,3);
 assert.equal(searchWatchDiscovery('',{language:'original',format:'interview'}).length,14);
 assert.equal(searchWatchDiscovery('entrevistas').length,20);
 assert.equal(searchWatchDiscovery('مقابلات').length,20);
 assert.match(discoveryMeta(WATCH_DISCOVERY.find(t=>t.id==='hans-clevers')),/Dutch audio.*English captions\/subtitles/);
});
test('recommendation interests contain only published reviewed title IDs and six local UI languages',()=>{
 for(const [key,ids] of Object.entries(WATCH_INTERESTS)){assert.deepEqual(recommendWatch(key).map(t=>t.id),ids);assert.equal(new Set(ids).size,ids.length);}
 assert.ok(recommendWatch('quick').every(t=>t.duration<=900));
 assert.ok(recommendWatch('technology').some(t=>t.id==='yoshua-bengio'));
 assert.equal(Object.keys(PICK_LANGUAGES).length,6);
 for(const [locale,copy] of Object.entries(PICK_COPY))assert.deepEqual(Object.keys(copy.topics),Object.keys(WATCH_INTERESTS),locale);
 assert.deepEqual(recommendWatch('invalid'),recommendWatch('featured'));
});
