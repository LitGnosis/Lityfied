'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../public'),{EPOCH,channels,schedule,makeClock,MAX_AGE}=require('../public/universe/live-guide-core.js');
assert.deepEqual(channels.map(c=>c.id),['space','interviews','intelligence']);
for(const c of channels){
 let offset=0;
 for(const [i,p] of c.programs.entries()){
  const a=schedule(c.id,EPOCH+offset),b=schedule(c.id,EPOCH+offset+p.ms-1),n=schedule(c.id,EPOCH+offset+p.ms);
  assert.equal(a.index,i);assert.equal(a.elapsed,0);assert.equal(b.remaining,1);assert.equal(n.index,(i+1)%c.programs.length);
  assert.equal(b.nextAt,EPOCH+offset+p.ms);
  if(p.external && c.id==='space'){assert.equal(c.id,'space');assert.equal(p.silent,true);assert.ok(p.ms>=600000 && p.width>=1280 && p.height>=720);assert.match(p.src,/^https:\/\/assets\.science\.nasa\.gov\/content\/dam\/science\/cds\/svs\/.+\.webm$/);assert.match(p.page,/^https:\/\/science\.nasa\.gov\/svs\//);assert.match(p.poster,/^\/universe\/open-catalog\/assets\/[a-z0-9-]+\.jpg$/);assert.ok(fs.statSync(path.join(root,p.poster)).size>1000,p.poster);}
  else if(c.id==='interviews'||c.id==='intelligence'){assert.equal(p.external,true);assert.equal(p.silent,false);assert.ok(p.ms>=600000&&p.width>=1280&&p.height>=720);assert.match(p.src,/^https:\/\/peertube\.beeldengeluid\.nl\/static\/webseed\/[0-9a-f-]+-1080\.mp4$/);assert.match(p.page,/^https:\/\/themindoftheuniverse\.org\/play\?id=[A-Za-z_]+$/);assert.equal(p.license,'https://creativecommons.org/licenses/by-sa/4.0/');assert.match(p.captionKind,/^(captions|subtitles)$/);for(const f of [p.poster,p.en])assert.ok(fs.statSync(path.join(root,f)).size>1000,f);}
  else if(c.type==='video'){for(const asset of [p.src,p.poster,p.en,p.es,p.page].filter(Boolean))assert.ok(fs.existsSync(path.join(root,asset)),asset);}
  else assert.match(p.src,/^https:\/\/litgnosis\.com\/podcast\/audio\/[A-Za-z0-9_-]+\.mp3(?:\?v=[A-Za-z0-9_-]+)?$/);
  offset+=p.ms;
 }
 assert.equal(schedule(c.id,EPOCH+offset).elapsed,0);
 assert.deepEqual(schedule(c.id,EPOCH+99).elapsed,schedule(c.id,EPOCH+99+offset*100).elapsed);
 assert.equal(schedule(c.id,EPOCH-1).remaining,1);
}
assert.throws(()=>schedule('kids',EPOCH));assert.throws(()=>schedule('space',NaN));
for(const n of ['live-guide.html','tv-mode.html']){const s=fs.readFileSync(path.join(root,'universe',n),'utf8');assert.match(s,/not a live broadcast/);assert.match(s,/preload="none"/);assert.doesNotMatch(s,/\bautoplay\b|https:\/\/(?!lityfied\.com|science\.nasa\.gov\/svs\/svs-faq\/|creativecommons\.org\/licenses\/by-sa\/4\.0\/)/);assert.match(s,/\/universe\/live-guide-core.js/);assert.match(s,/\/universe\/live-guide.js/);}
const config=fs.readFileSync(path.join(root,'../next.config.ts'),'utf8');
for(const [slug,file] of [['live','live-guide'],['tv','tv-mode'],['creators','creator-channels']])assert.ok(config.includes("source: '/watch/"+slug+"', destination: '/universe/"+file+".html'"));
const livePolicy=config.match(/\['\/watch\/live','\/watch\/tv','\/universe\/live-guide.html','\/universe\/tv-mode.html'\].*?value: "([^"]+)"/s)[1];assert.match(livePolicy,/media-src 'self' https:\/\/litgnosis\.com https:\/\/assets\.science\.nasa\.gov /);assert.deepEqual(livePolicy.match(/https:\/\/peertube\.beeldengeluid\.nl\/static\/webseed\/[0-9a-f-]+-1080\.mp4/g),channels.filter(c=>c.id!=='space').flatMap(c=>c.programs.map(p=>p.src)));assert.match(livePolicy,/; connect-src 'self'/);
assert.match(config,/\['\/watch\/creators','\/watch\/studio','\/universe\/creator-channels\.html'\]/);
// Two independent devices with different wall-clock skew and monotonic origins
// agree on the same server-based program/time, including after wall-clock edits.
let ma=1000,mb=90000,da=EPOCH+5*60000,db=EPOCH-8*60000;
const ca=makeClock(()=>ma,()=>da),cb=makeClock(()=>mb,()=>db);
assert.equal(ca.read().source,'device');assert.equal(cb.read().source,'device');
assert.equal(ca.accept(EPOCH+7500,1000,1100),true);
assert.equal(cb.accept(EPOCH+7500,90000,90100),true);
ma=1100;mb=90100;
assert.equal(ca.read().epochMs,cb.read().epochMs);
assert.equal(schedule('space',ca.read().epochMs).elapsed,7550);
da+=3600000;db-=3600000;ma+=3000;mb+=3000;
assert.equal(ca.read().epochMs,cb.read().epochMs);
assert.equal(schedule('space',ca.read().epochMs).elapsed,10550);
assert.equal(ca.accept(EPOCH,2000,5001),false);
assert.equal(ca.accept(NaN,0,10),false);
ma=1100+MAX_AGE+1;assert.equal(ca.read().source,'device');assert.equal(ca.read().epochMs,da);
const endpoint=fs.readFileSync(path.join(root,'../app/feed/utc-clock/route.ts'),'utf8');
assert.match(endpoint,/force-dynamic/);assert.match(endpoint,/Response.json\(\{epochMs:Date.now\(\)\}/);assert.match(endpoint,/Cache-Control':'no-store/);assert.doesNotMatch(endpoint,/fetch\(|process.env|request\./);
console.log('PASS server UTC midpoint, skewed clients, monotonic elapsed, stale fallback, no cache.');
console.log('PASS UTC boundaries, shared offsets, exact public media paths, no autoplay, route and CSP checks.');
