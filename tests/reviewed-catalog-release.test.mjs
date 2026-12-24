import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateManifest} from '../public/universe/open-catalog/catalog-core.mjs';
import {validateReviewedCatalog} from '../lib/watch-reviewed-catalog.mjs';
const input=JSON.parse(fs.readFileSync(new URL('../public/universe/open-catalog/reviewed-catalog.json',import.meta.url)));
test('published open catalog is approved by both validators with three eligible reviewed videos and twenty-one references',()=>{
 const m=validateManifest(input);validateReviewedCatalog(input);
 assert.equal(m.entries.length,24);
 assert.equal(m.entries.filter(x=>x.playback).length,3);
 assert.equal(m.entries.filter(x=>!x.playback).length,21);
 assert.equal(Math.round(m.entries.filter(x=>x.playback).reduce((s,x)=>s+x.runtimeSeconds,0)*1000),2204717);
 for(const e of m.entries.filter(x=>x.playback)){
  assert.equal(e.playback.verifiedSilent,true);assert.equal(e.playback.resolution,'1080p');
  assert.ok(fs.statSync(new URL('../public'+e.poster,import.meta.url)).size>1000);
  assert.equal(e.rights.sourceUrl,'https://science.nasa.gov/svs/svs-faq/');
 }
});
test('sample advertisement masquerading as an original cannot enter manifest',()=>{
 const invalid=structuredClone(input);
 invalid.entries[0].playback.src='https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4';
 assert.throws(()=>validateManifest(invalid));assert.throws(()=>validateReviewedCatalog(invalid));
});
