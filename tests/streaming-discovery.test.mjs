import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';
const html=readFileSync('public/universe/tv.html','utf8'),home=readFileSync('public/index.html','utf8');
test('stream-first entrance, approved HD title shelf and native playback preserved',()=>{
 assert.ok(html.indexOf('class="stream-hero"')<html.indexOf('id="screening-cards"'));assert.ok(html.indexOf('id="screening-cards"')<html.indexOf('id="lityfied-tv"'));
 const shelf=html.slice(html.indexOf('id="screening-cards"'),html.indexOf('id="watch-app-device"'));
 assert.equal((shelf.match(/data-screening-id="/g)||[]).length,3);
 for(const id of ['shelf-documentaries','lityfied-tv','watchlist-app','watch-app-hero','watch-app-rails','watch-app-live'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const target of shelf.matchAll(/(?:src|href)="(\/universe\/[^"#?]+)"/g))assert.ok(existsSync('public'+target[1]),target[1]);
 assert.match(html,/at least ten minutes in verified HD/);assert.doesNotMatch(html,/<video[^>]+src=|<source[^>]+src=|the-borrowed-door\.mp4|short\.mp4/);
 assert.match(home,/class="watch-button" href="\/watch"/);assert.match(home,/class="partner-button"/);assert.match(html,/device-only list/);
});
test('entire search catalog is unique and schema matches exact eligible title count',()=>{
 const ids=Array.from(html.matchAll(/data-screening-id="([^"]+)"/g),m=>m[1]);assert.equal(new Set(ids).size,3);
 const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);assert.equal(schema.mainEntity.numberOfItems,3);assert.equal(schema.mainEntity.itemListElement.length,3);
 assert.match(readFileSync('public/universe/screening-filters.js','utf8'),/shelf.hidden/);
});
