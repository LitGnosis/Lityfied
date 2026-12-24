import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SCHEMA,validateManifest,filterCatalog,runtime} from '../public/universe/open-catalog/catalog-core.mjs';
const entry=()=>({id:'test-nasa',title:'Synthetic review fixture',year:2026,kind:'visualization',description:'Synthetic silent integration test metadata, not a public title.',officialPage:'https://science.nasa.gov/svs/cosmic-cycles-1-the-sun/',rights:{status:'verified-public-domain',basis:'Test fixture, not a real rights assertion',attribution:'Synthetic test source',sourceUrl:'https://science.nasa.gov/svs/svs-faq/',reviewedAt:'2026-12-24'},runtimeSeconds:639.572,playback:{type:'reviewed-remote-silent-video',src:'https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014313/Cosmic_Cycles-The_Sun_Concert_50mbps.webm',verifiedSilent:true,resolution:'1080p'}});
const wrap=e=>({schema:SCHEMA,entries:[e]});
test('reviewed manifest only, exact duration to ms, and genuine source links',()=>{
 const actual=JSON.parse(readFileSync(new URL('../public/universe/open-catalog/reviewed-catalog.json',import.meta.url),'utf8'));
 assert.doesNotThrow(()=>validateManifest(actual));
 const result=validateManifest(wrap(entry())).entries[0];
 assert.equal(result.runtimeSeconds,639.572);assert.equal(runtime(result.runtimeSeconds),'10:40');assert.equal(runtime(3661.123),'1:01:01');
 assert.equal(result.playback.verifiedSilent,true);assert.match(result.playback.src,/\.webm$/);
 const m=entry();m.playback.src='https://svs.gsfc.nasa.gov/vis/a000000/a005000/test/fixture.mp4';assert.throws(()=>validateManifest(wrap(m)));
 assert.equal(result.playback.resolution,'1080p');
 const wrongDuration=entry();wrongDuration.runtimeSeconds=640;assert.throws(()=>validateManifest(wrap(wrongDuration)));
 const wrongPage=entry();wrongPage.officialPage='https://science.nasa.gov/svs/cosmic-cycles-4-the-moon/';assert.throws(()=>validateManifest(wrap(wrongPage)));
});
test('pending, unknown metadata and unmeasured or audio-capable playback fail closed',()=>{
 for(const change of [
  e=>e.rights.status='pending',e=>e.rights.attribution='',e=>e.rights.reviewedAt='2026-02-30',e=>e.rights.basis='',e=>e.pending=true,e=>e.rating=5,e=>e.audience='kids',e=>e.playback.verifiedSilent=false,e=>delete e.runtimeSeconds,e=>e.runtimeSeconds=NaN,e=>e.runtimeSeconds=1.1234,e=>e.playback.type='external-embed',e=>e.playback.resolution='480p',e=>e.runtimeSeconds=599
 ]){const e=entry();change(e);assert.throws(()=>validateManifest(wrap(e)));}
 assert.throws(()=>validateManifest({schema:SCHEMA,entries:[entry(),entry()]}));
});
test('direct media allowlist refuses third-party and unsafe URLs or unapproved paths',()=>{
 for(const u of [
  'https://example.com/a.webm','http://svs.gsfc.nasa.gov/vis/a.mp4',
  'https://svs.gsfc.nasa.gov.evil.example/vis/a.mp4',
  'https://user@svs.gsfc.nasa.gov/vis/a.mp4','https://svs.gsfc.nasa.gov:444/vis/a.mp4',
  'https://svs.gsfc.nasa.gov/vis/a.mp4?x=1','https://svs.gsfc.nasa.gov/vis/a.mp4#x',
  'https://svs.gsfc.nasa.gov/vis/../../vis/a.mp4','https://svs.gsfc.nasa.gov/vis/%2e%2e/a.mp4',
  'https://svs.gsfc.nasa.gov/vis/a.mp3','https://assets.science.nasa.gov/unapproved/a.webm',
  'https://svs.gsfc.nasa.gov/unapproved/a.webm','data:video/mp4;base64,AAAA'
 ]){const e=entry();e.playback.src=u;assert.throws(()=>validateManifest(wrap(e)),u);}
 for(const u of ['https://example.com/film','https://science.nasa.gov/movie.mp4','javascript:alert(1)','https://127.0.0.1/']){const e=entry();e.officialPage=u;assert.throws(()=>validateManifest(wrap(e)),u);}
});
test('safe local playback and actual links-only titles have separate filter states',()=>{
 const a=entry();assert.throws(()=>validateManifest(wrap({...a,playback:{type:'local-silent-video',src:'/universe/open-catalog/media/fixture.mp4',verifiedSilent:true}})));
 const b=entry();b.id='source-only';b.title='Learning resource';b.kind='education';delete b.playback;delete b.runtimeSeconds;
 const list=validateManifest({schema:SCHEMA,entries:[a,b]}).entries;
 assert.equal(filterCatalog(list,{query:'Learning'}).length,1);
 assert.equal(filterCatalog(list,{kind:'education'}).length,1);
 assert.equal(filterCatalog(list,{availability:'source'}).length,1);
 assert.equal(filterCatalog(list,{availability:'playable'}).length,1);
 assert.throws(()=>validateManifest(wrap({...a,poster:'https://example.com/poster.jpg'})));
 assert.throws(()=>validateManifest(wrap({...a,playback:{...a.playback,src:'/universe/open-catalog/media/../fixture.mp4'}})));
});
