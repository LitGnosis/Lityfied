'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../public');
const feed=JSON.parse(fs.readFileSync(path.join(root,'litgnosis-tv-feed.json'),'utf8'));
const page=fs.readFileSync(path.join(root,'universe/tv.html'),'utf8');
// Explicit allowlist of already published screening entries; update only after review.
assert.deepEqual(feed.items.map(i=>[i.id,i.page,i.media??null,i.audience]),[
  [
    "the-programming-teaser",
    "https://www.youtube.com/watch?v=hW6QqFws2i4",
    "https://assets.vidiq.com/compositions/b71f39bb-5b61-402f-bd1c-7ce56bd20f7f/zcdggyewylwpq900jlfvq06h.mp4",
    "general"
  ],
  [
    "lityfied-studio-ident",
    "https://lityfied.com/universe/tv.html#studio-ident-title",
    "https://lityfied.com/universe/lityfied-studio-ident.mp4",
    "general"
  ],
  [
    "mirror",
    "https://share.descript.com/view/ND4ACnigmyO",
    null,
    "general"
  ],
  [
    "old-rule",
    "https://share.descript.com/view/O76QEeoEeNu",
    null,
    "general"
  ],
  [
    "thoughts",
    "https://share.descript.com/view/NyIGFNDkh2g",
    null,
    "general"
  ],
  [
    "lore",
    "https://share.descript.com/view/L08VsA4yhMk",
    null,
    "general"
  ],
  [
    "lantern-signal",
    "https://www.youtube.com/watch?v=SfLYuW_xACI",
    null,
    "general"
  ],
  [
    "i-said-friday",
    "https://www.dailymotion.com/video/xc50262",
    null,
    "adult"
  ]
]);
assert.equal(new Set(feed.items.map(i=>i.id)).size,feed.items.length);
assert.match(feed.distributionStatus,/not a live channel.*not|not a live channel.*approved FAST feed/i);
assert.match(feed.distributionStatus,/No commercial redistribution rights are granted/);
assert.equal(feed.type,'owned-site on-demand catalog');
assert.ok(Object.keys(feed).every(k=>['schemaVersion','title','language','type','distributionStatus','items'].includes(k)));
for(const item of feed.items){
 assert.ok(Object.keys(item).every(k=>['id','title','kind','page','media','durationSeconds','mediaAvailability','audience'].includes(k)));
 assert.ok(page.includes(item.title));
 for(const href of [item.page,item.media].filter(Boolean)){
  const url=new URL(href);
  assert.equal(url.protocol,'https:');
  assert.equal(url.username,'');assert.equal(url.password,'');
  if(item.id==='the-programming-teaser'&&href===item.media){
   const local='/universe/studio-front/programming-teaser-inline.mp4';
   assert.ok(page.includes(local)&&fs.statSync(path.join(root,local)).size>1000);
  }else assert.ok(page.includes(url.hostname==='lityfied.com'?(url.hash.slice(1)||url.pathname):href),href);
 }
}
console.log('Screening catalog passes: eight allowlisted public entries; no new rights, credentials, private media, or broadcast schedule.');
