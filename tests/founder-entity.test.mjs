import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(path,'utf8');
const langs=['en','es','pt','fr','hi','ja'];
const clean = l => l === 'en' ? '/joey-sosa' : '/'+l+'/joey-sosa';
const profile='https://litgnosis.com/joey-sosa#person';
const never = /(?:linkedin[.]com|architect-progress|localStorage|analytics|<iframe|<script[^>]+src=)/i;
const archive = JSON.parse(read('public/config/live-endpoints.js').match(/INTERVIEW_PRESS_LINKS = Object.freeze\(([^\n]+)\);/)[1]);
test('public studio profiles are readable documents with reciprocal real locale alternates',()=>{
 const sitemap=read('public/sitemap.xml');
 const config=read('next.config.ts');
 const proxy=read('proxy.ts');
 for(const lang of langs){
  const doc=read('public/universe/joey-sosa-'+lang+'.html');
  assert.match(doc,new RegExp('<html lang="'+lang+'"'));
  assert.ok(doc.includes('<link rel="canonical" href="https://lityfied.com'+clean(lang)+'">'));
  assert.ok(config.includes("source: '"+clean(lang)+"', destination: '/universe/joey-sosa-"+lang+".html'"));
  assert.ok(proxy.includes('"'+clean(lang)+'",'));
  assert.doesNotMatch(doc,never);
  assert.doesNotMatch(doc,/>undefined</);
  if(lang==='en') assert.match(doc,/href="https:\/\/litgnosis[.]com\/vault[.]html">Free Transformation Workbook<\/a>/);
  for(const alt of langs) assert.ok(doc.includes('hreflang="'+alt+'" href="https://lityfied.com'+clean(alt)+'"'));
  const entry=sitemap.split('</url>').find(part=>part.includes('<loc>https://lityfied.com'+clean(lang)+'</loc>'));
  assert.ok(entry);
  assert.match(entry,/<priority>0\.9<\/priority>/);
  if(entry.includes('<lastmod>'))assert.match(entry,/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  const graph=JSON.parse(doc.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
  assert.equal(graph.filter(e=>e['@type']==='Person').length,1);
  assert.equal(graph.find(e=>e['@type']==='Person')['@id'],profile);
  assert.equal(graph.find(e=>e['@type']==='ProfilePage').mainEntity['@id'],profile);
  const ids=graph.map(e=>e['@id']); assert.equal(new Set(ids).size,ids.length);
  assert.ok(graph.some(e=>e['@type']==='Course'));
  for(const {url} of archive) assert.ok(doc.includes(url));
 }
});
test('adult home advertises the founder profile in both navigation regions',()=>{
 const home=read('public/index.html');
 assert.equal((home.match(/href="\/joey-sosa"/g)||[]).length,2);
 assert.doesNotMatch(home,/linkedin[.]com/i);
});
