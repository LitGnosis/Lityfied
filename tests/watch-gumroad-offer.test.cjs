const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {release,safeRelease,bundleCard}=require('../scripts/partners/gumroad-bundle.cjs');
const url='https://litgnosis.gumroad.com/l/xwxgsz';
const old='https://litgnosis.gumroad.com/l/ebgtzj';
test('replacement offer and exact affiliate terms remain product-scoped and gated',()=>{
 assert.equal(release.priceUsd,19);
 assert.deepEqual(safeRelease(),{product:url,application:'https://litgnosis.gumroad.com/affiliates'});
 for(const key of ['ownerAuthorized','digitalRightsConfirmed','publishedProductConfirmed','ownerDeliveryTestPassed'])assert.equal(safeRelease({...release,[key]:false}),null,key);
 assert.equal(safeRelease({...release,product:old}),null);
 assert.equal(safeRelease({...release,priceUsd:27}),null);
 assert.equal(safeRelease({...release,commission:51}).application,null);
});
test('all eight public cards show precisely two ebooks, the $19 offer, and localized exclusion copy',()=>{
 const paths=[['en','public/books.html'],['en','public/universe/shop.html'],...['en','es','pt','fr','hi','ja'].map(l=>[l,'public/universe/partners'+(l==='en'?'':'-'+l)+'.html'])];
 for(const [lang,path] of paths){
  const html=fs.readFileSync(path,'utf8');
  const card=html.match(/<section[^>]*id="sovereign-digital-bundle"[\s\S]*?<\/section>/)?.[0];
  assert.ok(card,path);
  assert.equal(card,bundleCard(lang,path==='public/books.html'?'panel':'card'));
  assert.match(card,/Lit Gnosis Sovereign Foundations – Digital Edition/);
  assert.match(card,/Where Illusions End and Illumination Begins/);
  assert.match(card,/Nice Gets Played, Lit Gets Respected/);
  assert.equal((card.match(/<li lang="en">/g)||[]).length,2,path);
  assert.doesNotMatch(card,/Why Being Poor Is Expensive|ebgtzj|Complete Sovereign Bundle/);
  assert.match(card,/19/);
  assert.match(card,/PDF/);
  assert.match(card,/Transformation Vault/);
  assert.equal(html.includes('id="affiliate-application"'),path.includes('/partners'),path);
 }
});
