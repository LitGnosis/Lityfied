import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const js = read('public/config/live-endpoints.js');
const { worldwideChannelUrl } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const links = read('public/universe/links.html');
const deals = read('public/universe/deals.html');

test('official link fallbacks match six validated public destinations', () => {
  const matches = Array.from(links.matchAll(/href="([^"]+)" data-channel="([^"]+)"/g));
  assert.equal(matches.length, 6);
  for (const [, url, key] of matches) assert.equal(worldwideChannelUrl(key), url, key);
  assert.equal(worldwideChannelUrl('snapchatLitGnosis', {released:true,url:'https://snapchat.com/explore'}), null);
  assert.match(links, /href="\/illumination\/index.html" data-social-quiz-link/);
  assert.match(links, /href="\/illumination\/tracker.html"/);
  assert.doesNotMatch(links, /checkout|\$27|Printify/);
});

test('six deal lanes remain review-only and crawlable using self canonicals', () => {
  assert.equal(Array.from(deals.matchAll(/data-brief="/g)).length, 6);
  assert.doesNotMatch(deals, /<form|https:\/\/[^"]*stripe|\$150|\$450|\$1,500|equity round/);
  for (const [name, html] of [['links', links], ['deals', deals]]) {
    const url = 'https://lityfied.com/' + name;
    assert.ok(read('public/sitemap.xml').includes('<loc>' + url + '</loc>'));
    assert.ok(read('proxy.ts').includes('"/' + name + '"'));
    assert.ok(html.includes('rel="canonical" href="' + url + '"'));
    const json = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(json.url, url);
    assert.equal(json['@type'], 'CollectionPage');
  }
});
