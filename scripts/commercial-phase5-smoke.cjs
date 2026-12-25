'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.resolve(__dirname, '../public/commercial-studio.html'), 'utf8');
const source = fs.readFileSync(path.resolve(__dirname, '../public/universe/commercial-brief.js'), 'utf8');
function section(id) {
  const start = html.indexOf('<section id="' + id + '"');
  assert.ok(start >= 0, id);
  return html.slice(start, html.indexOf('</section>', start));
}
const packages = section('packages');
assert.deepEqual([...packages.matchAll(/class="price">([^<]+)/g)].map(m=>m[1]), ['$297','$797','$1,497']);
assert.ok(html.includes('QUOTE ONLY · PROPOSED STARTING ESTIMATE'));
assert.deepEqual([...section('expanded-services').matchAll(/class="estimate">([^<]+)/g)].map(m=>m[1]),
  ['$397','$497','$1,500','$2,500','$3,500','$10,000','Custom quote']);
assert.match(html, /class="estimate">\$2,500\/mo/);
const industries = section('industry-concepts');
for (const key of ['music','publishing','property','restaurant','hotels','fashion','sports','education','tech','automotive','tourism','agencies','training','gaming','film','personal','small-business','international']) {
  assert.ok(industries.includes('id="industry-'+key+'"'),key);
}
for (const key of ['skit','anime','brand','music','book','training','explainer','monthly','game','series','enterprise']) {
  assert.ok(html.includes('data-brief-service="'+key+'"'),key);
}
assert.equal([...section('inquiry-paths').matchAll(/data-brief-intent=/g)].length,5);
for (const match of html.matchAll(/href="(mailto:contact@lityfied\.com[^"]+)"/g)) {
  const url = new URL(match[1].replaceAll('&amp;','&'));
  assert.equal(url.pathname,'contact@lityfied.com');
  assert.equal(url.searchParams.get('cc'),null);assert.equal(url.searchParams.get('bcc'),null);
}
assert.match(html,/Nothing is sent from this page/);
assert.match(html,/No charge or reservation is made here/);
assert.match(source,/option.*dataset\.key === key/);
assert.match(source,/new URLSearchParams\(window\.location\.search\)/);
assert.doesNotMatch(source,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage/);
console.log('Commercial Phase 5: price estimates, all industry lanes, inquiry paths, mailto routing and no automatic submission/retention verified.');
