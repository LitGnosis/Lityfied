'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const home=read('public/index.html');
assert.match(home,/Explore Lit Gnosis Books &amp; Mastery/);
assert.match(home,/Lityfied TV 24\/7/);
assert.match(home,/Universe Arcade/);
const js=read('public/universe/architect-progress.js');
let touches=0;const make=(pathname)=>({location:{hostname:'lityfied.com',pathname},localStorage:{getItem(){touches++;return null},setItem(){touches++}},dispatchEvent(){}});
const child=make('/universe/glowville-game.html');vm.runInNewContext(js,{window:child});assert.equal(child.ArchitectProgress,undefined);assert.equal(touches,0);
const adult=make('/universe/passport.html');vm.runInNewContext(js,{window:adult,Event:class{}});assert.ok(adult.ArchitectProgress);assert.equal(adult.ArchitectProgress.read().available,true);
for(const path of ['public/universe/lil-lit.html','public/universe/glowville-lanterns.html','public/universe/glowville-game.html','public/glowville-game.html']){
 const h=read(path);
 assert.doesNotMatch(h,/architect-progress\.js|scouter-progress\.js|domain-identity\.js|localStorage|document\.cookie|sendBeacon|affiliate-application|sovereign-bundle-buy/i,path);
}
const gate=require('./partners/gumroad-bundle.cjs');
assert.equal(gate.safeRelease({...gate.release,payoutCleared:false}),null);
if(process.env.GUMROAD_PAYOUT_CLEARED!=='true'){
 for(const path of ['public/books.html','public/universe/shop.html',...['','-es','-pt','-fr','-hi','-ja'].map(l=>'public/universe/partners'+l+'.html')])assert.doesNotMatch(read(path),/id="(?:sovereign-bundle-buy|affiliate-application)"/,path);
}
console.log('Five-pillar source smoke checks passed');
