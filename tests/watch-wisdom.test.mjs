import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';import {PROGRAMS} from '../public/universe/wisdom/player.mjs';
const html=readFileSync('public/universe/wisdom.html','utf8'),config=readFileSync('next.config.ts','utf8'),rails=readFileSync('public/universe/watch-app/rails.mjs','utf8'),player=readFileSync('public/universe/wisdom/player.mjs','utf8');
test('both owner-approved files use Lityfied playback and exact verified Drive viewer URLs',()=>{
 assert.deepEqual(Object.keys(PROGRAMS),['james-allen','helena-blavatsky']);
 const expected={'james-allen':['1qLSbNEhxn4KCdgQbM-uSU0EJv6bKmy8V',637.041667],'helena-blavatsky':['1MUHD6PRmAaTVLZc9I3AbPYzUuyyND7R1',627.875]};
 for(const [id,[key,seconds]] of Object.entries(expected)){
  const v=PROGRAMS[id];assert.equal(v.url,'https://drive.google.com/file/d/'+key+'/preview');assert.equal(v.duration,seconds);
  assert.ok(existsSync('public'+v.poster));assert.ok(html.includes('data-wisdom-id="'+id+'"'));assert.ok(rails.includes("['"+id+"'"));
 }
 assert.doesNotMatch(html,/<iframe|<video|<audio|<script[^>]+https?:/i);
 assert.doesNotMatch(player,/youtube|googlevideo/i);assert.match(player,/createElement\('iframe'\)/);assert.match(player,/Press play to watch with sound/);
 assert.match(html,/synthetic narration/i);assert.match(html,/Not an archival recording of James Allen/);assert.match(html,/Not an original archival recording/);
});
test('Wisdom route permits only the two approved Drive preview endpoints, includes sources and no dummy cards',()=>{
 const section=config.split("...['/watch/wisdom','/universe/wisdom.html']")[1].split("...['/watch/mindset'")[0];
 for (const v of Object.values(PROGRAMS)) assert.ok(section.includes(v.url));assert.match(section,/media-src 'none'/);assert.doesNotMatch(section,/youtube/);assert.match(section,/no-referrer/);
 assert.doesNotMatch(html,/coming soon|placeholder|Goddard|Murphy/i);assert.match(html,/English captions/);assert.match(html,/gutenberg.org\/ebooks\/4507/);assert.match(html,/gutenberg.org\/ebooks\/55618/);
});
