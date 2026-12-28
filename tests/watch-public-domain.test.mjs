import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {PROGRAMS} from '../public/universe/public-domain/player.mjs';
const html=readFileSync('public/universe/public-domain.html','utf8'),config=readFileSync('next.config.ts','utf8'),rails=readFileSync('public/universe/watch-app/rails.mjs','utf8');
test('two exact reviewed publisher renditions, local covers captions, no passive remote media',()=>{
 assert.equal(Object.keys(PROGRAMS).length,2);
 for(const [id,p] of Object.entries(PROGRAMS)){
  assert.match(p.src,/^https:\/\/assets\.science\.nasa\.gov\//);assert.ok(config.includes(p.src));assert.ok(existsSync('public'+p.poster));assert.ok(existsSync('public'+p.cc));
  assert.match(readFileSync('public'+p.cc,'utf8'),/^WEBVTT\n\n[\s\S]+--> /);assert.ok(html.includes('data-pd-id="'+id+'"'));assert.ok(rails.includes(p.title));
 }
 assert.doesNotMatch(html,/<video|<iframe|<audio|<script[^>]+https?:/i);
 assert.ok(html.includes('No ads are inserted into these source videos'));assert.ok(config.includes("source: '/watch/public-domain'"));
});
test('catalog is labelled educational, source credited, not original or guaranteed ad inventory',()=>{assert.match(html,/independent educational screenings, not Lityfied Originals/);assert.match(html,/NASA SVS rights FAQ/);assert.match(html,/Learning notes &amp; credits/);assert.match(html,/33 min · 1080p/);assert.match(html,/5 min 51 sec · 720p/);});
