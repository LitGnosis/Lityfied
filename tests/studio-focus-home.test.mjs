import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const home=readFileSync('public/index.html','utf8');
const explore=readFileSync('public/universe/explore.html','utf8');
test('focused public homepage shows one reel, three finished works and one enterprise CTA',()=>{
 const main=home.slice(home.indexOf('<main'),home.indexOf('</main>'));
 assert.equal((main.match(/<video\b/g)||[]).length,1);
 assert.equal((main.match(/class="work"/g)||[]).length,3);
 assert.equal((main.match(/class="partner-button"/g)||[]).length,1);
 assert.match(main,/href="\/commercial-studio[.]html"/);
 assert.match(home,/href="\/deals" data-home-copy="businessNav"/);
 assert.match(main,/finished-work-showreel\.mp4/);
 assert.doesNotMatch(main,/exploration XP|home-development|solar-gold-quick-store|development teaser|data-visit/);
 assert.doesNotMatch(home,/frontdoor\.js|architect-progress\.js|scouter-progress\.js/);
 for(const target of main.matchAll(/(?:href|src|poster)="(\/universe\/[^"#?]+)"/g)) assert.ok(existsSync('public'+target[1]),target[1]);
});
test('moved content is preserved and the dated roadmap is separate',()=>{
 for(const id of ['home-more','home-development','rank','vault-creators']) assert.match(explore,new RegExp('id="'+id+'"'));
 assert.match(readFileSync('public/universe/shop.html','utf8'),/id="solar-gold-quick-store"/);
 assert.match(readFileSync('public/studio-discovery/newsroom.html','utf8'),/id="roadmap"/);
});
