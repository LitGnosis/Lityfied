import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('locally encoded studio phone links are explicit voluntary adult navigation',()=>{
 for(const [slug,url] of [['books','https://lityfied.com/books'],['advertise','https://lityfied.com/studio-licensing/sponsor-one-sheet.pdf']]){
  const svg=read('public/universe/watch-promos/qr-'+slug+'.svg');
  assert.ok(svg.includes('aria-label="QR code for '+url+'"'));
  assert.match(svg,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.doesNotMatch(svg,/<script|<foreignObject|\bhref=|\bon[a-z]+=|<image/i);
  for(const f of ['public/universe/tv.html','public/universe/tv-mode.html'])assert.ok(read(f).includes('/universe/watch-promos/qr-'+slug+'.svg'));
 }
 for(const f of ['public/universe/tv.html','public/universe/tv-mode.html']){
  const html=read(f); assert.match(html,/<details class="watch-phone-links">/);
  assert.ok(html.includes('No tracking QR codes or paid sponsor implied.'));assert.ok(html.includes('/studio-licensing/sponsor-one-sheet.pdf')&&html.includes('Sponsor Media Kit (PDF)')&&html.includes('Sponsorship inquiry'));assert.match(read('public/studio-licensing/sponsor-one-sheet.pdf'),/^%PDF/);
 }
});
test('family experiences never reference new adult offer, sponsor or QR modules',()=>{
 const family=['public/universe/glowville-lanterns.html','public/universe/hospitality-family.html','public/universe/lil-lit.html',...fs.readdirSync(new URL('../public/family/',import.meta.url),{recursive:true}).filter(x=>x.endsWith('.html')).map(x=>'public/family/'+x)];
 assert.ok(family.length>1);
 for(const f of family){
  assert.ok(fs.existsSync(new URL('../'+f,import.meta.url)),f);
  const html=read(f);
  assert.doesNotMatch(html,/watch-promo(?:s|[.\-])|watch-house-offers|\/watch\/advertise|watch-phone-links|sponsor-campaign|sponsor-one-sheet\.pdf/);
 }
});
