'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), {test}=require('node:test');
const base=path.join(__dirname,'..');
const options=[['studio','public/illumination','lityfied.com']];
const importModule=async f=>import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(f,'utf8')).toString('base64'));
function browser(host, pathname, search){
 const store=new Map();
 return {location:{hostname:host,pathname,search},dispatchEvent:()=>{},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},store};
}
test('eligibility is exact, rejects ambiguous tags and never touches family storage',async()=>{
 for(const [kind,folder,host] of options){
  const m=await importModule(path.join(base,folder,'passport-adapter.js'));
  for(const code of ['tiktok','ig','yt','x','snap','tg']){
   const b=browser(host,'/illumination/index.html','?src='+code);
   assert.equal(m.eligibleSocialVisit(b),true);
   assert.equal(b.store.size,0);
  }
  for(const search of ['', '?src=TikTok','?src=bad','?src=ig&src=ig','?src=ig&utm_source=tg'])assert.equal(m.eligibleSocialVisit(browser(host,'/illumination/index.html',search)),false);
  assert.equal(m.eligibleSocialVisit(browser(host,'/universe/glowville-lanterns.html','?src=ig')),false);
  assert.equal(m.eligibleSocialVisit(browser('foreign.example','/illumination/index.html','?src=ig')),false);
 }
});
test('studio uses separate bonus key and reset retains redemption without modifying base awards',()=>{
 const window=browser('lityfied.com','/illumination/index.html','?src=tg');
 const j=fs.readFileSync(path.join(base,'public/universe/scouter-progress.js'),'utf8');
 vm.runInNewContext(j,{window,Event});
 const m=window.LityfiedScouter;
 assert.equal(m.claimSocialQuizBonus(),false);
 assert.equal(m.record('quiz:illumination-complete'),true);
 assert.equal(m.claimSocialQuizBonus(),true);
 assert.equal(m.read().score,50);
 assert.equal(m.claimSocialQuizBonus(),false);
 assert.equal(m.read().ids.length,1);
 assert.equal(window.store.get(m.socialBonusKey),'earned');
 assert.equal(m.reset(),true);
 assert.equal(m.read().score,0);
 assert.equal(m.read().socialBonusClaimed,true);
 assert.equal(m.claimSocialQuizBonus(),false);
});
