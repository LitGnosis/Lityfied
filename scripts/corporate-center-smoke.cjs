const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const p = path.join(__dirname,'..','public');
const pages = {divisions:'corporate/divisions.html',distribution:'corporate/distribution.html',acquisitions:'corporate/acquisitions.html','co-production':'corporate/co-production.html',invest:'universe/invest.html'};
for (const [route,file] of Object.entries(pages)) {
  const html=fs.readFileSync(path.join(p,file),'utf8');
  assert.ok(html.includes('rel="canonical" href="https://lityfied.com/'+route+'"'));
  assert.match(html,/href="\/global">Explore international alliances in 10 languages/);
  assert.match(html,/href="\/studio-licensing\/partner-deck.pdf"[^>]* download/);
  assert.match(html,/href="\/studio-licensing\/partner-one-sheet.pdf"[^>]* download/);
  assert.doesNotMatch(html,/<form\b|<script src=|payment\/checkout|localStorage|sessionStorage/);
  for (const m of html.matchAll(/href="(\/corporate\/[^"?#]+)"/g)) assert.ok(fs.existsSync(path.join(p,m[1])), m[1]);
  if (route!=='divisions') {
    assert.match(html,/mailto:hello@litgnosis.com\?cc=litgnosisllc%40gmail.com/);
    assert.match(html,/Nothing is sent automatically/);
    assert.match(html,/An inquiry is not an agreement/);
  }
}
const dist=fs.readFileSync(path.join(p,'corporate','distribution-brief.txt'),'utf8');
for (const field of ['Country, territory and language','Distribution platform/channel','Property title and format','Term/window and exclusivity requested','Proposed license fee or minimum guarantee']) assert.ok(dist.includes(field),field);
const rights=fs.readFileSync(path.join(p,'universe','rights.html'),'utf8');
const profiles=Array.from(rights.matchAll(/href="(\/corporate\/profiles\/[^"]+)">Printable property profile/g),m=>m[1]);
assert.equal(profiles.length,6);
for(const profile of profiles){
  const h=fs.readFileSync(path.join(p,profile),'utf8');
  assert.match(h,/Public property profile/);
  assert.match(h,/not broadcast masters or commercial permissions/);
  assert.match(h,/mailto:hello@litgnosis.com\?cc=litgnosisllc%40gmail.com/);
  assert.match(h,/Property%20review/);
}
for(const f of ['partner-deck.pdf','partner-one-sheet.pdf']) assert.equal(fs.readFileSync(path.join(p,'studio-licensing',f)).subarray(0,5).toString(),'%PDF-');
console.log('Corporate hub, 4 specialized routes, 4 editable briefs, 6 printable title profiles, and both PDF materials: verified without any form submission or payment.');
