'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('public/books.html','utf8');
const exact=["https://www.kobo.com/us/en/ebook/lit-gnosis-where-illusions-end-and-illumination-begins","https://www.kobo.com/us/en/ebook/lit-gnosis-nice-gets-played-lit-gets-respected"];
test('Kobo discovery: exactly two verified title-local ebook links, no Book III or family link',()=>{
 const published=html.match(/<section\b[^>]*id="published-editions"[^>]*>[\s\S]*?<\/section>/)[0];
 const cards=[...published.matchAll(/<article>[\s\S]*?<\/article>/g)].map(x=>x[0]);
 assert.equal(cards.length,3);
 for(let i=0;i<3;i++){
  const links=[...cards[i].matchAll(/href="(https:\/\/www\.kobo\.com\/[^"]+)"/g)].map(x=>x[1]);
  assert.deepEqual(links,i<2?[exact[i]]:[]);
  assert.match(cards[i],/data-published-format="print"/);
  assert.match(cards[i],/data-published-format="retailer"/);
  assert.match(cards[i],/data-published-format="audio"/);
 }
 assert.equal((html.match(/href="https:\/\/www\.kobo\.com\//g)||[]).length,2);
 assert.match(html,/id="sovereign-bundle-buy"/);
 assert.match(html,/id="edition-dialog"/);
});
