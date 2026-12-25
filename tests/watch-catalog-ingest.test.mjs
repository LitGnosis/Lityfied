import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SOURCE_QUERIES,MAX_REMOTE_BYTES,MANUAL_TARGETS,NASA_PAGES,archiveSearchURL,archiveMetadataURL,isAllowedMetadataURL,fetchArchiveJSON,archiveCandidates,emptyQueue,mergeCandidates,attachItemMetadata,validateCandidateQueue} from '../lib/watch-catalog-ingest.mjs';
import {validateReviewedCatalog,isOfficialSource,isReviewedNasaMedia} from '../lib/watch-reviewed-catalog.mjs';

const row={identifier:'review-fixture',mediatype:'movies',title:'Example archive candidate',description:'<p>Unverified metadata</p>',subject:['spirituality','film'],collection:['feature_films'],licenseurl:'https://creativecommons.org/publicdomain/mark/1.0/'};
const payload={response:{docs:[row]}};
test('exact twenty fixed Archive metadata search lanes, page/row and URL allowlist',()=>{
 assert.equal(Object.keys(SOURCE_QUERIES).length,20);
 for(const name of ['physiology','strategy_philosophy','analytical_psychology','new_thought','stoicism','eastern_philosophy','william_james','mythology_religion'])assert.ok(Object.hasOwn(SOURCE_QUERIES,name),name);
 for(const source of Object.keys(SOURCE_QUERIES)){
  const u=archiveSearchURL(source,{rows:10,page:2});assert.equal(u.hostname,'archive.org');assert.equal(u.pathname,'/advancedsearch.php');assert.equal(u.searchParams.get('q'),SOURCE_QUERIES[source]);assert.ok(isAllowedMetadataURL(u));
  assert.match(SOURCE_QUERIES[source],/^mediatype:movies AND /);
 }
 assert.throws(()=>archiveSearchURL('other'));assert.throws(()=>archiveSearchURL('nasa',{rows:11}));assert.throws(()=>archiveSearchURL('nasa',{page:3}));
 const u=archiveSearchURL('nasa');u.searchParams.set('q','*:*');assert.ok(!isAllowedMetadataURL(u));
 const v=archiveSearchURL('nasa');v.searchParams.set('redirect','https://localhost');assert.ok(!isAllowedMetadataURL(v));
 assert.equal(archiveMetadataURL('review-fixture').href,'https://archive.org/metadata/review-fixture');
 for(const bad of ['..','foo/../bar','a%2fb','a?foo','https://other.example/film'])assert.throws(()=>archiveMetadataURL(bad));
 for(const bad of ['http://archive.org/metadata/test','https://localhost/metadata/test','https://127.0.0.1/metadata/test','https://169.254.169.254/metadata/test','https://[::1]/metadata/test','https://archive.org:443/metadata/test','https://archive.org:8080/metadata/test','https://user@archive.org/metadata/test','https://archive.org.evil.example/metadata/test','https://archive.org/download/test/audio.mp3','https://archive.org/details/test','https://archive.org/metadata/test?foo=bar','https://archive.org/a/../metadata/test'])assert.equal(isAllowedMetadataURL(bad),false,bad);
});
test('bounded metadata GET only; redirect, type and body errors fail closed',async()=>{
 const url=archiveSearchURL('nasa');let requests=0;
 const json=await fetchArchiveJSON(url,{fetchImpl:async(href,opts)=>{
  requests++;assert.equal(href,url.href);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.ok(opts.signal);
  return new Response(JSON.stringify(payload),{headers:{'content-type':'application/json'}});
 }});
 assert.deepEqual(json,payload);
 await assert.rejects(fetchArchiveJSON('https://archive.org/download/file',{fetchImpl:async()=>{requests++;}}),/Blocked/);assert.equal(requests,1);
 await assert.rejects(fetchArchiveJSON(url,{fetchImpl:async()=>new Response('',{status:302,headers:{location:'http://127.0.0.1'}})}),/Unexpected/);
 await assert.rejects(fetchArchiveJSON(url,{fetchImpl:async()=>new Response('html',{headers:{'content-type':'text/html'}})}),/Unexpected/);
 await assert.rejects(fetchArchiveJSON(url,{fetchImpl:async()=>new Response('{}',{headers:{'content-type':'application/json','content-length':String(MAX_REMOTE_BYTES+1)}})}),/large/);
 await assert.rejects(fetchArchiveJSON(url,{fetchImpl:async()=>new Response(' '.repeat(MAX_REMOTE_BYTES+1),{headers:{'content-type':'application/json'}})}),/large/);
 await assert.rejects(fetchArchiveJSON(url,{fetchImpl:async()=>new Response('{not-json}',{headers:{'content-type':'application/json'}})}),/Invalid/);
});
test('search result remains unapproved, deduplicates across feeds; item metadata has no files or playback',()=>{
 const a=archiveCandidates(payload,'feature_films',{rows:1})[0],b=archiveCandidates(payload,'spirituality',{rows:1})[0];
 assert.equal(a.status,'pending-rights-review');assert.equal(a.itemPage,'https://archive.org/details/review-fixture');
 assert.equal(a.metadata.description,'Unverified metadata');assert.equal(a.metadata.licenseUrlClaim,row.licenseurl);assert.equal(a.itemMetadata,null);
 let q=mergeCandidates(mergeCandidates(emptyQueue(),[a]),[b,a]);assert.equal(q.candidates.length,1);assert.deepEqual(q.candidates[0].sources,['feature_films','spirituality']);
 assert.deepEqual(mergeCandidates(q,[a,b]),q);
 q=attachItemMetadata(q,row.identifier,{metadata:{...row,rights:'unverified claim',runtime:'12:00'},files:[{name:'movie.mp4',format:'Video'}]});
 assert.equal(q.candidates[0].itemMetadata.rightsTextClaim,'unverified claim');
 assert.equal(q.candidates[0].itemMetadata.durationClaim,'12:00');assert.equal(q.candidates[0].status,'pending-rights-review');
 assert.doesNotMatch(JSON.stringify(q),/movie\.mp4|"playback"|verified-licensed|verified-public-domain/);
 assert.throws(()=>attachItemMetadata(q,'not-discovered',{metadata:row}),/existing candidate/);
 assert.throws(()=>attachItemMetadata(q,row.identifier,{metadata:{...row,identifier:'wrong'}}),/does not match/);
 assert.throws(()=>validateCandidateQueue({...q,candidates:[{...q.candidates[0],status:'approved'}]}),/Invalid/);
 assert.throws(()=>validateCandidateQueue({...q,candidates:[{...q.candidates[0],playback:{src:'fake'}}]}),/Invalid/);
 assert.deepEqual(archiveCandidates({response:{docs:[{...row,mediatype:'audio'},{...row,identifier:'../bad'},{...row,title:''}]}},'nasa'),[]);
 const unsafe=archiveCandidates({response:{docs:[{...row,licenseurl:'https://127.0.0.1/private'}]}},'nasa')[0];
 assert.equal(unsafe.metadata.licenseUrlClaim,null);
});
test('requested Blender/NASA and named films are fixed references only; no sample/fake episode entries',()=>{
 assert.equal(MANUAL_TARGETS.length,18);assert.equal(NASA_PAGES.length,7);
 assert.equal(MANUAL_TARGETS.filter(x=>x.officialPage?.startsWith('https://studio.blender.org/projects/')).length,4);
 assert.ok(MANUAL_TARGETS.every(x=>x.status==='pending-rights-review'));
 assert.doesNotMatch(JSON.stringify(MANUAL_TARGETS),/For Bigger|Nice Gets Played|\.mp4|\.webm|kid-safe/i);
});
const nasa={id:'fixture-sun',title:'Synthetic rights review metadata',kind:'visualization',description:'Fixture only',officialPage:'https://science.nasa.gov/svs/cosmic-cycles-1-the-sun/',rights:{status:'verified-licensed',basis:'Fixture basis, not actual rights evidence',attribution:'Fixture',sourceUrl:'https://science.nasa.gov/svs/svs-faq/',reviewedAt:'2026-12-24'},runtimeSeconds:639.572,playback:{type:'reviewed-remote-silent-video',src:'https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/a014313/Cosmic_Cycles-The_Sun_Concert_50mbps.webm',verifiedSilent:true,resolution:'1080p'}};
const manifest=e=>({schema:'lityfied-open-catalog/v1',entries:[e]});
test('reviewed catalog requires exact NASA video-only source/media/runtime pair and rights review fields',()=>{
 assert.deepEqual(validateReviewedCatalog(manifest(nasa)),manifest(nasa));
 const wrong=[
  {...nasa,runtimeSeconds:639},
  {...nasa,officialPage:'https://science.nasa.gov/svs/cosmic-cycles-2-earth-our-home/'},
  {...nasa,rights:{...nasa.rights,status:'pending-rights-review'}},
  {...nasa,rights:{...nasa.rights,sourceUrl:'https://science.nasa.gov/svs/cosmic-cycles-1-the-sun/'}},
  {...nasa,playback:{...nasa.playback,src:nasa.playback.src.replace('The_Sun','Earth')}},
  {...nasa,playback:{...nasa.playback,verifiedSilent:false}},
  {...nasa,playback:{...nasa.playback,src:'https://169.254.169.254/vis/foo.mp4'}},
  {...nasa,playback:{...nasa.playback,src:nasa.playback.src+'?x=y'}},
  {...nasa,poster:'https://other.example/img.png'},
  {...nasa,age:'kids'}
 ];
 for(const entry of wrong)assert.throws(()=>validateReviewedCatalog(manifest(entry)),/rejected/);
 assert.equal(isReviewedNasaMedia('https://svs.gsfc.nasa.gov/vis/../vis/test.mp4'),false);
 assert.equal(isOfficialSource('https://archive.org/details/../details/test'),false);
 assert.equal(isOfficialSource('https://archive.org.evil.example/details/x'),false);
 assert.equal(isOfficialSource('https://archive.org/download/x.mp4'),false);
});
test('curated title link-only row never needs streaming metadata; local playback requires separate review',()=>{
 const reference={...nasa,id:'reference',kind:'film',officialPage:'https://archive.org/details/fixture-movie',rights:{...nasa.rights,sourceUrl:'https://archive.org/details/fixture-movie'}};
 delete reference.playback;delete reference.runtimeSeconds;
 assert.deepEqual(validateReviewedCatalog(manifest(reference)),manifest(reference));
 const local={...reference,poster:'/universe/open-catalog/assets/reference.webp',runtimeSeconds:61.5,playback:{type:'local-silent-video',src:'/universe/open-catalog/media/reference.mp4',verifiedSilent:true,captions:'/universe/open-catalog/media/reference.vtt'}};
 assert.throws(()=>validateReviewedCatalog(manifest(local)),/10-minute HD/);
 assert.throws(()=>validateReviewedCatalog(manifest({...local,runtimeSeconds:700,playback:{...local.playback,resolution:'1080p'}})),/10-minute HD/);
 const verified={...nasa,id:'fixture-review'};assert.deepEqual(validateReviewedCatalog(manifest(verified)),manifest(verified));
 assert.throws(()=>validateReviewedCatalog(manifest({...local,playback:{...local.playback,src:'/universe/open-catalog/media/../reference.mp4'}})),/rejected/);
 assert.throws(()=>validateReviewedCatalog({schema:'lityfied-open-catalog/v1',entries:[verified,verified]}),/duplicate/);
});

test('Disappearing Ice exact pair; Roman B-roll remains source-reference only',()=>{
 const ice={...nasa,id:'fixture-ice',officialPage:'https://svs.gsfc.nasa.gov/4616/',runtimeSeconds:208.7,playback:{...nasa.playback,src:'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004600/a004616/SeaIceAgeComp_noArrows_4k_rev1_1080p30.webm',resolution:'1080p'}};
 const roman={...nasa,id:'fixture-roman',officialPage:'https://svs.gsfc.nasa.gov/14948/',runtimeSeconds:213.913,playback:{...nasa.playback,src:'https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014900/a014948/Footage_-_Roman_Integration_Mezzinine_View_-_no_audio.webm',resolution:'4K'}};
 assert.throws(()=>validateReviewedCatalog(manifest(ice)),/10-minute HD/);
 const iceReference={...ice};delete iceReference.playback;assert.equal(validateReviewedCatalog(manifest(iceReference)).entries.length,1);
 assert.throws(()=>validateReviewedCatalog(manifest(roman)),/rejected/);
 const romanReference={...roman};delete romanReference.playback;delete romanReference.runtimeSeconds;
 assert.equal(validateReviewedCatalog(manifest(romanReference)).entries.length,1);
 assert.throws(()=>validateReviewedCatalog(manifest({...ice,playback:{...ice.playback,resolution:'4K'}})),/rejected/);
 assert.throws(()=>validateReviewedCatalog(manifest({...roman,playback:{...roman.playback,src:ice.playback.src}})),/rejected/);
 assert.throws(()=>validateReviewedCatalog(manifest({...roman,playback:{...roman.playback,resolution:'1080p'}})),/rejected/);
});
