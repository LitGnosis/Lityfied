'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../public'),{EPOCH,channels,schedule}=require('../public/universe/live-guide-core.js');
assert.deepEqual(channels.map(c=>c.id),['prime','mindset']);
for(const c of channels){
 let offset=0;
 for(const [i,p] of c.programs.entries()){
  const a=schedule(c.id,EPOCH+offset),b=schedule(c.id,EPOCH+offset+p.ms-1),n=schedule(c.id,EPOCH+offset+p.ms);
  assert.equal(a.index,i);assert.equal(a.elapsed,0);assert.equal(b.remaining,1);assert.equal(n.index,(i+1)%c.programs.length);
  assert.equal(b.nextAt,EPOCH+offset+p.ms);
  if(c.type==='video'){for(const asset of [p.src,p.poster,p.en,p.es,p.page].filter(Boolean))assert.ok(fs.existsSync(path.join(root,asset)),asset);}
  else assert.match(p.src,/^https:\/\/litgnosis\.com\/podcast\/audio\/[A-Za-z0-9_-]+\.mp3(?:\?v=[A-Za-z0-9_-]+)?$/);
  offset+=p.ms;
 }
 assert.equal(schedule(c.id,EPOCH+offset).elapsed,0);
 assert.deepEqual(schedule(c.id,EPOCH+99).elapsed,schedule(c.id,EPOCH+99+offset*100).elapsed);
 assert.equal(schedule(c.id,EPOCH-1).remaining,1);
}
assert.throws(()=>schedule('kids',EPOCH));assert.throws(()=>schedule('prime',NaN));
for(const n of ['live-guide.html','tv-mode.html']){const s=fs.readFileSync(path.join(root,'universe',n),'utf8');assert.match(s,/not a live broadcast/);assert.match(s,/preload="none"/);assert.doesNotMatch(s,/\bautoplay\b|https:\/\/(?!lityfied\.com)/);assert.match(s,/\/universe\/live-guide-core.js/);assert.match(s,/\/universe\/live-guide.js/);}
const config=fs.readFileSync(path.join(root,'../next.config.ts'),'utf8');
for(const [slug,file] of [['live','live-guide'],['tv','tv-mode'],['creators','creator-channels']])assert.ok(config.includes("source: '/watch/"+slug+"', destination: '/universe/"+file+".html'"));
assert.match(config,/media-src 'self' https:\/\/litgnosis\.com; connect-src 'self'/);
assert.match(config,/\['\/watch\/creators','\/watch\/studio','\/universe\/creator-channels\.html'\]/);
console.log('PASS UTC boundaries, shared offsets, exact public media paths, no autoplay, route and CSP checks.');
