'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const root=path.resolve(__dirname,'../public');
const get=p=>fs.readFileSync(path.join(root,p),'utf8');
const manifest=JSON.parse(get('universe/screening-technical-manifest.json'));
assert.equal(manifest.titles.length,6);
assert.deepEqual(manifest.titles.map(t=>t.id),['programming-episode-one','borrowed-door','studio-ident','programming-teaser','vespera-seventh-window','partner-showreel']);
const sheet=get('universe/screening-technical.html'), slate=get('universe/screening-slate.html');
assert.match(sheet,/A public viewing link is not permission to redistribute/);
assert.ok(slate.includes('/universe/screening-technical.html'));
assert.match(sheet,/not approved broadcast or commercial delivery masters/i);
const csv=get('universe/screening-technical-manifest.csv');
assert.equal(csv.trim().split(/\r?\n/).length,7);
function verify(a){
 const url=new URL(a.url);assert.equal(url.origin,'https://lityfied.com');assert.equal(url.search,'');assert.equal(url.hash,'');
 assert.ok(url.pathname.startsWith('/universe/'));
 assert.doesNotMatch(url.pathname,/private|master|owner|\.{2}/i);
 const b=fs.readFileSync(path.join(root,url.pathname));assert.equal(b.length,a.bytes);assert.equal(crypto.createHash('sha256').update(b).digest('hex'),a.sha256);
}
for(const t of manifest.titles){
 assert.ok(sheet.includes('id="'+t.id+'"'));
 assert.ok(csv.includes(t.media.sha256));
 verify(t.media);verify(t.publicPoster);t.captions.forEach(verify);
 assert.equal(t.sourceDecode,'passed');
 if(t.id==='partner-showreel'){assert.equal(t.media.durationSeconds,35);assert.match(t.notes,/portfolio evidence/);assert.equal(t.viewingPage,'https://lityfied.com/universe/watch-partner-showreel.html');const reel=get('universe/watch-partner-showreel.html');assert.ok(reel.includes('/universe/studio-front/partner-showreel.mp4')&&reel.includes('/universe/studio-front/partner-showreel-en.vtt'));continue;}
 const p=get('universe/watch-'+t.id+'.html');assert.ok(p.includes('href="/universe/screening-technical.html#'+t.id+'"'));
 assert.equal(t.captions.length,[1,2,2,0,2][manifest.titles.indexOf(t)]);
}
assert.equal(manifest.titles[0].media.durationSeconds,224.833333);
assert.equal(manifest.titles[0].media.video.width,854);
assert.equal(manifest.titles[0].media.video.height,480);
assert.doesNotMatch(sheet,/<video\b|<iframe\b|\bautoplay\b/i);
console.log('Six public-only technical entries; actual source SHA/byte verification and linked HTML/CSV/JSON passed. No media duplication or additional player.');
