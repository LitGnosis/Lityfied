'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const publicRoot=path.resolve(__dirname,'../public');
const get=(file)=>fs.readFileSync(path.join(publicRoot,file),'utf8');
const slate=get('universe/screening-slate.html'), tv=get('universe/tv.html');
assert.ok(tv.includes('href="/universe/screening-slate.html"'));
const rows=[
 ['programming-episode-one','programming-episode-one/episode.mp4',1],
 ['borrowed-door','the-borrowed-door.mp4',2],
 ['studio-ident','lityfied-studio-ident.mp4',2],
 ['programming-teaser','studio-front/programming-teaser-inline.mp4',0],
 ['vespera-seventh-window','friday-lore/vespera-and-the-seventh-window/short.mp4',2]
];
for(const [slug,asset,captionCount] of rows){
 const url='/universe/watch-'+slug+'.html', source='/universe/'+asset;
 assert.ok(slate.includes('href="'+url+'"'));
 const html=get(url);
 assert.ok(html.includes('rel="canonical" href="https://lityfied.com'+url+'"'));
 assert.ok(html.includes('src="'+source+'" type="video/mp4"'));
 assert.ok(html.includes('href="'+source+'"'));
 assert.equal([...html.matchAll(/<track kind="captions"/g)].length,captionCount);
 for(const match of html.matchAll(/(?:src|poster)="(\/universe\/[^"]+)"/g)){
  assert.ok(fs.statSync(path.join(publicRoot,match[1])).size>0,match[1]);
 }
 assert.doesNotMatch(html,/<video\b[^>]*\bautoplay\b|(?:localStorage|sendBeacon|gtag|<iframe)\b/i);
 assert.ok(html.includes('Public viewing is not a distribution license'));
}
assert.match(slate,/not yet released as full series/);
assert.ok(slate.includes('href="/lil-lit"'));
assert.ok(slate.includes('Caption tracks and broadcast master specifications have not been verified'));
assert.equal(JSON.parse(slate.split('<script type="application/ld+json">')[1].split('</script>')[0]).mainEntity.itemListElement.length,14);
console.log('Screening slate passes: 14 actual public selections; 5 first-party video and caption pages; explicit release/rights status; separate family destination.');
