const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..', 'public', 'universe');
const html = fs.readFileSync(path.join(root, 'rights.html'), 'utf8');
const source = fs.readFileSync(path.join(root, 'buyer-catalog.js'), 'utf8');
const cards = Array.from(html.matchAll(/<article class="catalog-card" data-catalog-category="([^"]+)" data-catalog-stage="([^"]+)">([\s\S]*?)<\/article>/g), m => ({
  hidden: false, textContent: m[3].replace(/<[^>]*>/g, ' '), dataset: {catalogCategory:m[1], catalogStage:m[2]}
}));
assert.ok(cards.length >= 20, 'Buyer catalog has named public properties');
assert.equal(cards.filter(c => c.hidden).length, 0, 'Catalog is visible without JS');
assert.match(html, /Catalog listings are not offers or grants of rights/);
assert.match(html, /Public playback is not a broadcast master delivery/);
assert.match(html, /data-catalog-stage="development"/);
assert.match(html, /<link rel="canonical" href="https:\/\/lityfied\.com\/rights">/);
assert.doesNotMatch(source, /\b(fetch|localStorage|sessionStorage|XMLHttpRequest)\b/);
const ids = ['catalog-filters','catalog-cards','catalog-search','catalog-category','catalog-stage','catalog-reset','catalog-count','catalog-empty'];
const nodes = Object.fromEntries(ids.map(id => [id, {hidden:true, value:'', events:{}, addEventListener(name,fn){this.events[name]=fn}, focus(){this.focused=true}, querySelectorAll(){return cards}}]));
vm.runInNewContext(source,{document:{getElementById:id=>nodes[id]}});
const visible=()=>cards.filter(c=>!c.hidden);
assert.equal(nodes['catalog-filters'].hidden,false);
assert.equal(visible().length,cards.length);
nodes['catalog-search'].value='borrowed door';nodes['catalog-search'].events.input();
assert.equal(visible().length,1);
assert.match(visible()[0].textContent,/The Borrowed Door/);
nodes['catalog-category'].value='games';nodes['catalog-category'].events.change();
assert.equal(visible().length,0);
assert.equal(nodes['catalog-empty'].hidden,false);
nodes['catalog-reset'].events.click();
assert.equal(visible().length,cards.length);
assert.equal(nodes['catalog-search'].focused,true);
nodes['catalog-stage'].value='beta';nodes['catalog-stage'].events.change();
assert.equal(visible().length,1);assert.match(visible()[0].textContent,/Illusion Breaker: Ascension/);
nodes['catalog-reset'].events.click();
nodes['catalog-category'].value='audio';nodes['catalog-category'].events.change();
assert.equal(visible().length,3);
for (const c of html.matchAll(/href="mailto:contact@lityfied.com\?subject=Rights%20inquiry[^"]+"/g)) {
  assert.doesNotMatch(c[0],/[?&](?:amp;)?(?:cc|bcc)=/i);assert.match(c[0],/Territory%20and%20language/);assert.match(c[0],/Budget%20and%20timing/);
}
assert.equal((html.match(/href="mailto:contact@lityfied.com\?subject=Rights%20inquiry/g)||[]).length,cards.length);
const investor=fs.readFileSync(path.join(root,'invest.html'),'utf8');
assert.match(investor,/Business office: Wilmington, Delaware/);
assert.doesNotMatch(investor,/Dallas \/ Addison, Texas/);
assert.match(investor,/not an investment solicitation/);
console.log(`Buyer catalog passes: ${cards.length} public property entries, stage/category/text/reset/empty behavior, title-specific inquiries, canonical office and disclosures.`);
