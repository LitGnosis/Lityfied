'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const base=path.resolve(__dirname,'..');
const get=f=>fs.readFileSync(path.join(base,f),'utf8');
for(const script of ['scene-studio-schema.test.cjs','screening-catalog-smoke.cjs','screening-privacy-smoke.cjs','screening-filters-smoke.cjs','screening-watchlist-smoke.cjs','lityfied-tv-queue-smoke.cjs','video-discovery-smoke.cjs']){
 execFileSync(process.execPath,[path.join(__dirname,script)],{stdio:'inherit'});
}
const tv=get('public/universe/tv.html');
assert.match(tv,/on-demand playlist, not a live broadcast/);
assert.match(tv,/id="lityfied-tv-retry"[^>]+hidden/);
assert.doesNotMatch(tv,/<video\b[^>]*\bautoplay\b/i);
const family=get('public/universe/glowville-lanterns.html');
const externalScripts=[...family.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(x=>x[1]);
assert.deepEqual(externalScripts,['/universe/glowville-lanterns/story.js']);
const familySource=get('public/universe/glowville-lanterns/story.js');
assert.doesNotMatch(family+familySource,/\b(?:localStorage|sessionStorage|fetch|XMLHttpRequest|sendBeacon|gtag|document\.cookie|ArchitectProgress)\b/);
assert.doesNotMatch(family,/<(?:iframe|form)\b|href="[^"]*(?:checkout|advertise|affiliate)/i);
const theater=get('public/universe/programming-theater/ArcaneSceneEngine.js');
for(const feature of ['character','foreground','1000/12','nativeAudio','voiceToggle','captionToggle'])assert.ok(theater.includes(feature),feature);
const editor=get('public/studio-editor.html');
assert.match(editor,/Vertical 9:16/);assert.match(editor,/12 fps on twos/);assert.match(editor,/Set narration and score/);
assert.match(get('proxy.ts'),/LITYFIED_LOCAL_SCENE_EDITOR [^|]+[|]{2} !loopback/);
for(const game of ['signal-runner','illumination-core','lantern-signal']){
 assert.match(get('public/universe/arcade.html'),new RegExp('/universe/'+game+'[.]html'));
 assert.ok(get('public/universe/'+game+'.html').length>2000);
}
console.log('Global TV release smoke: finite honest player copy, private editor gate, adult Theater features, isolated family entry and original Arcade paths.');
