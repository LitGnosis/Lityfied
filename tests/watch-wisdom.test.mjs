import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';import {PROGRAMS} from '../public/universe/wisdom/player.mjs';
const html=readFileSync('public/universe/wisdom.html','utf8'),config=readFileSync('next.config.ts','utf8'),rails=readFileSync('public/universe/watch-app/rails.mjs','utf8');
test('only the completed owner-approved unlisted video is in the Wisdom shelf',()=>{
 assert.deepEqual(Object.keys(PROGRAMS),['james-allen']);assert.equal(PROGRAMS['james-allen'].videoId,'Pdei0UQVUvs');
 assert.equal(PROGRAMS['james-allen'].duration,637.041667);assert.ok(config.includes('https://www.youtube-nocookie.com/embed/Pdei0UQVUvs'));
 assert.ok(existsSync('public/universe/wisdom/assets/james-allen-square.jpg'));assert.ok(html.includes('data-wisdom-id="james-allen"'));assert.ok(rails.includes('/watch/wisdom#james-allen'));
 assert.doesNotMatch(html,/<iframe|<video|<audio|<script[^>]+https?:/i);
 assert.match(html,/Synthetic narration|synthetic narration/i);assert.match(html,/Not an archival recording of James Allen/);
});
test('public route has specific embed policy and no unverified draft films',()=>{assert.ok(config.includes("source: '/watch/wisdom'"));assert.doesNotMatch(html,/coming soon|placeholder|Helena|Goddard|Murphy/i);assert.match(html,/English captions/);assert.match(html,/gutenberg.org\/ebooks\/4507/);});
