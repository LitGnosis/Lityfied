import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('public/commercial-studio.html');
function section(id){const start=html.indexOf('<section id="'+id+'"');assert.ok(start>=0);return html.slice(start,html.indexOf('</section>',start));}
test('faceless alias leads to existing canonical commercial studio with quote-only brief',()=>{
 assert.match(read('next.config.ts'),/source: '\/faceless', destination: '\/commercial-studio\.html#faceless-production', permanent: false/);
 assert.match(html,/<option data-key="faceless">Faceless video production — request a quote<\/option>/);
 assert.match(section('faceless-production'),/href="\?service=faceless&amp;intent=quote#brief-builder" data-brief-service="faceless" data-brief-intent="quote"/);
 assert.deepEqual([...section('packages').matchAll(/class="price">([^<]+)/g)].map(m=>m[1]),['$297','$797','$1,497']);
 assert.match(section('faceless-production'),/promo\.mp4/);assert.match(section('faceless-production'),/promo-en\.vtt/);
 assert.doesNotMatch(html,/<form\b/i);
 const js=read('public/universe/commercial-brief.js');
 assert.match(js,/mailto:contact@lityfied\.com\?/);
 assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB/);
});
test('six static concepts preserve storyboards and quote links, no silent video/player/download exposure in public section',()=>{
 const s=section('industry-motion-samples');
 assert.doesNotMatch(s,/<(?:video|audio|iframe)\b|\.mp4\b|silent/i);
 assert.equal((s.match(/class="card sample-card"/g)||[]).length,6);
 assert.equal((s.match(/Three-beat storyboard/g)||[]).length,6);
 assert.equal((s.match(/data-brief-intent="brief"/g)||[]).length,6);
 for(const name of ['hospitality','publishing','retail','education','technology','property']){
  assert.match(s,new RegExp('src="/universe/commercial-samples/'+name+'\\.webp"'));
  const bytes=readFileSync(new URL('../public/universe/commercial-samples/'+name+'.webp',import.meta.url));
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');
 }
 assert.match(html,/href="\/studio-licensing\/creative-reel"/);
});
