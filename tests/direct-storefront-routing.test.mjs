import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const links=s=>[...s.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(m=>({url:m[1].replaceAll('&amp;','&'),label:m[2].replace(/<[^>]+>/g,'').trim()}));
const SKUS=['where-hc','nice-hc','why-hc','lil-lit-pb'];
const target=(sku,locale='en')=>'https://litgnosis.com/books/'+(sku==='lil-lit-pb'?'lil-lit-educator-order':'checkout')+'?locale='+locale+'&sku='+sku;
const tee='https://litgnosis.com/merch/?item=solar-gold-quick-store';
test('four published print editions use exact Lit Gnosis checkout, with parent gate for Lil Lit',()=>{
 const s=read('public/books.html'),a=links(s);
 for(const sku of SKUS)assert.ok(a.some(x=>x.url===target(sku)&&/Order Direct from Lit Gnosis/.test(x.label)),sku);
 assert.doesNotMatch(s,/www\.lulu\.com\/shop\/|Shop Here Lulu|Shop Here Amazon/);
 for(let i=1;i<=3;i++)assert.ok(a.some(x=>x.url==='https://litgnosis.com/book-'+i+'.html'));
 assert.ok(a.some(x=>x.url==='https://litgnosis.gumroad.com/l/xwxgsz'));
 assert.equal(a.filter(x=>x.label==='Audio on Spotify').length,3);
});
test('physical merchandise points to live verified product destinations, no POD vendor redirect',()=>{
 for(const p of ['public/universe/shop.html','public/universe/explore.html']){
  const s=read(p);assert.ok(links(s).some(x=>x.url===tee&&/Order Solar Gold Tee Direct from Lit Gnosis/.test(x.label)),p);
  assert.doesNotMatch(s,/litgnosis\.printful\.me|Shop Solar Gold Tee at Printful/);
 }
 const shop=links(read('public/universe/shop.html'));assert.ok(shop.some(x=>x.url==='https://litgnosis.com/merch/'&&x.label==='Shop Lit Gnosis'));
 for(const id of ['hoodie','crewneck','stay-lit-tee','nice-gets-played-tee','solar-mug','stay-lit-tote','notebook'])assert.ok(shop.some(x=>x.url==='https://litgnosis.com/merch/?item='+id),id);
 assert.equal(shop.filter(x=>x.url.startsWith('https://litgnosis.com/merch/?item=')).length,8);
 assert.doesNotMatch(read('public/universe/shop.html'),/printify\.me|printful\.me|www\.lulu\.com/i);
 assert.ok(shop.some(x=>x.url==='https://litgnosis.com/books/checkout'));assert.ok(shop.some(x=>x.url==='https://litgnosis.gumroad.com/l/xwxgsz'));
});
test('all six founder pages link exact print editions in supported checkout locales',()=>{
 for(const lang of ['en','es','pt','fr','hi','ja']){
  const a=links(read('public/universe/joey-sosa-'+lang+'.html'));for(const sku of SKUS)assert.ok(a.some(x=>x.url===target(sku,lang==='ja'?'en':lang)),lang+' '+sku);
  assert.ok(a.some(x=>x.url.includes('amazon.com/stores/Joey-Sosa')),lang+' author page must remain');
 }
});
test('family landing stays free and isolated from commerce',()=>{
 const s=read('public/universe/lil-lit.html');assert.doesNotMatch(s,/books\/checkout|books\/lil-lit-educator-order|merch\/|gumroad|printful|affiliate|<script|<form|<iframe/i);
});
