import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {featured} from '../public/universe/watch-app/hero.mjs';
import {TITLES} from '../public/universe/watch-app/rails.mjs';
import {TITLES as parties} from '../lib/watch-party.mjs';
import {RELEASED} from '../public/universe/watch-promo-policy.mjs';
const retired='programming-episode-one';
test('withdrawn viewing edition is unavailable in all public discovery and playback registries',()=>{
 for(const f of ['public/index.html','public/universe/tv.html','public/universe/screening-slate.html','public/universe/screening-technical-manifest.json','public/sitemap.xml','public/video-sitemap.xml','public/universe/live-guide-core.js','public/universe/lityfied-tv.js','public/universe/screening-progress.js','public/universe/watch-party/party.js','app/feed/mrss/route.ts'])assert.ok(!readFileSync(f,'utf8').includes(retired),f);
 assert.ok(!existsSync('public/universe/watch-'+retired+'.html'));
 assert.ok(!existsSync('public/universe/'+retired+'/episode.mp4'));
 assert.ok(!featured.some(t=>t.slug===retired));
 assert.ok(!TITLES.some(t=>t.id===retired));
 assert.ok(!parties[retired]&&!RELEASED[retired]);
 assert.match(readFileSync('proxy.ts','utf8'),/status: 410/);
 assert.match(readFileSync('public/universe/studio-front/finished-work-showreel-en.vtt','utf8'),/00:00:28.000/);
});
