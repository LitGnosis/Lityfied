import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';
import {isPublicEpisodeSource} from '../public/universe/listen-catalog.js';
const html=readFileSync('public/universe/listen.html','utf8');
test('published snapshot contains 12 unique approved public feed MP3 links',()=>{
 const sources=[...html.matchAll(/data-source="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(sources.length,12);assert.equal(new Set(sources).size,12);assert.ok(sources.every(isPublicEpisodeSource));assert.ok(existsSync('public/universe/studio-front/podcast-cover.webp'));
 assert.match(html,/preload="none"/);assert.doesNotMatch(html,/<audio[^>]*\bautoplay/);assert.match(html,/Official RSS/);
});
test('reject enclosure outside exact public podcast audio namespace',()=>{
 assert.ok(isPublicEpisodeSource('https://litgnosis.com/podcast/audio/story.mp3?v=abcdef123'));
 for(const s of ['http://litgnosis.com/podcast/audio/a.mp3','https://litgnosis.com.evil.example/podcast/audio/a.mp3','https://litgnosis.com/podcast/audio/../a.mp3','https://litgnosis.com/podcast/audio/a.mp3?redirect=https://evil.test','javascript:alert(1)','https://litgnosis.com/podcast/audio/a.mp3#anything','https://litgnosis.com/podcast/audio/a%2fb.mp3','https://user@litgnosis.com/podcast/audio/a.mp3'])assert.equal(isPublicEpisodeSource(s),false,s);
});
test('Listen is adult scoped and linked from watch, homepage and sitemap',()=>{
 assert.match(readFileSync('public/index.html','utf8'),/href="\/listen" data-stream-copy="listen">Listen<\/a>/);
 assert.match(readFileSync('public/universe/tv.html','utf8'),/href="\/listen">Podcasts/);
 assert.match(readFileSync('next.config.ts','utf8'),/source: '\/listen', destination: '\/universe\/listen.html'/);
 assert.match(readFileSync('public/sitemap.xml','utf8'),/https:\/\/lityfied.com\/universe\/listen.html/);
 for(const f of ['public/universe/lil-lit.html','public/universe/glowville-game.html'])assert.doesNotMatch(readFileSync(f,'utf8'),/listen-catalog\.js|\/feed\/podcast/);
});
