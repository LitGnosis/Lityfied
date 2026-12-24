import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';
const html=readFileSync('public/universe/tv.html','utf8'), home=readFileSync('public/index.html','utf8');
test('stream-first entrance, verified title shelves and original playback preserved',()=>{
 assert.ok(html.indexOf('class="stream-hero"')<html.indexOf('id="screening-cards"'));
 assert.ok(html.indexOf('id="screening-cards"')<html.indexOf('id="lityfied-tv"'));
 const shelf=html.slice(html.indexOf('id="screening-cards"'),html.indexOf('id="featured-player"'));
 assert.equal((shelf.match(/data-screening-id="/g)||[]).length,12);
 for(const id of ['shelf-originals','shelf-documentaries','shelf-essays','lityfied-tv','utc-channel','watchlist-app','featured-player'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const target of shelf.matchAll(/(?:src|href)="(\/universe\/[^"#?]+)"/g))assert.ok(existsSync('public'+target[1]),target[1]);
 for(const path of ['stream-programming.webp','stream-borrowed.webp','stream-vespera.webp'])assert.ok(existsSync('public/universe/studio-front/'+path));
 assert.match(html,/Illustrated promotional key art/);assert.match(html,/not a live broadcast/);
 assert.match(home,/class="watch-button" href="\/watch"/);assert.match(home,/class="partner-button"/);
 assert.match(html,/No account, tracking, or cross-device sync/);
});
test('entire search catalog is unique and schema matches title count',()=>{
 const ids=Array.from(html.matchAll(/data-screening-id="([^"]+)"/g),m=>m[1]);assert.equal(new Set(ids).size,12);
 const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);assert.equal(schema.mainEntity.numberOfItems,12);assert.equal(schema.mainEntity.itemListElement.length,12);
 assert.match(readFileSync('public/universe/screening-filters.js','utf8'),/shelf.hidden/);
});
