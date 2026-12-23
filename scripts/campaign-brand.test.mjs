import test from 'node:test';import assert from 'node:assert/strict';
import {BRAND,parseMetadata,publicLabel,normalizeBrand,buildCampaign,readBrand,validateEditedHooks} from '../public/creator-lab/campaign-brand-core.mjs';
const brand={schema:BRAND,name:'Sample original brand',primary:'#D4AF37',secondary:'#271137',tagline:'A small studio',audience:'readers',facts:['Contains 60 pages.','Uses recycled paper.']};
const product={title:'Sample notebook',description:'A plain notebook.',url:'https://example.com/book',price:'USD 19.00'};
test('Explicit metadata pasted, URL is label, never inferred claims',()=>{
 assert.deepEqual(parseMetadata('og:title: Sample notebook\nog:description: A plain notebook.\nog:url: https://example.com/book'),{title:product.title,description:product.description,url:product.url});
 const c=buildCampaign(brand,product,true);assert.equal(c.hooks.length,3);assert.equal(c.product.url,product.url);
 assert.ok(c.hooks.every(h=>h.body.includes(brand.facts[0])&&h.cta.includes(product.price)));
 assert.ok(c.hooks[0].text.includes(brand.facts[0]));assert.ok(c.hooks[1].text.includes(brand.facts[1]));assert.ok(c.hooks[2].text.includes(product.description));
});
test('Reject HTML, unknown fields, duplicates and unsafe URL labels',()=>{
 for(const x of ['<meta property="og:title" content="hi">','og:image: https://example.com/pixel','og:title: A\ntitle: B'])assert.throws(()=>parseMetadata(x));
 for(const x of ['javascript:alert(1)','https://user:pass@example.com','http://127.0.0.1/','http://a.internal','https://example.com?token=1','file:///test'])assert.throws(()=>publicLabel(x));
});
test('Brand kit roundtrip and user review gate',()=>{
 assert.deepEqual(readBrand(JSON.stringify(brand)),normalizeBrand(brand));assert.throws(()=>buildCampaign(brand,product,false));
 assert.throws(()=>buildCampaign({...brand,facts:[]},product,true));assert.throws(()=>buildCampaign(brand,{...product,price:'50% off today'},true));
 assert.throws(()=>normalizeBrand({...brand,primary:'red'}));assert.throws(()=>readBrand('x'.repeat(65537)));
});
test('Editable ad structures validate bounded text',()=>{
 const c=buildCampaign(brand,product,true);c.hooks[1].text='Reviewed alternate wording';assert.equal(validateEditedHooks(c.hooks)[1].text,'Reviewed alternate wording');
 assert.throws(()=>validateEditedHooks([{...c.hooks[0],text:'<script>'},...c.hooks.slice(1)]));
});
