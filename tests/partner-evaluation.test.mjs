import {test} from 'node:test';
import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const read = path => readFileSync(new URL('../'+path, import.meta.url),'utf8');
const page=read('public/corporate/partner-evaluation.html');
const invest=read('public/universe/invest.html');
test('dated inventory counts match the reviewed public catalog, not finance or audience metrics',()=>{
 const watch=read('public/universe/tv.html');
 assert.ok((watch.match(/data-screening-id="/g)||[]).length===3);
 assert.match(page,/3<\/strong><span>Reviewed HD open-catalog screenings/);
 assert.match(invest,/3<\/strong><span>Reviewed HD open-catalog screenings/);
 assert.match(read('public/corporate/gaming.html'),/Five playable titles/);
 assert.match(read('public/commercial-studio.html'),/Explore six original commercial storyboards/);
 assert.match(page,/Portfolio inventory · not audience or sales/);
 assert.match(page,/Standalone Lityfied metrics not asserted/);
 assert.match(invest,/not published verified standalone revenue/);
});
test('evaluation is discoverable from corporate, enterprise and distribution routes',()=>{
 for(const route of ['public/universe/invest.html','public/universe/deals.html','public/corporate/distribution.html'])assert.match(read(route),/href="\/corporate\/partner-evaluation.html/);
 for(const target of ['\/watch','\/play','\/gaming','\/universe\/screening-technical.html','\/creator-lab\/editor','\/creator-lab\/screenplay.html','\/partners#partner-inquiry','\/rights#buyer-catalog','\/studio-licensing\/partner-deck.pdf'])assert.match(page,new RegExp('href="'+target+'"'));
 assert.match(page,/id="diligence"/);
 assert.match(page,/No financial statements, current valuation, funding target/);
 assert.match(page,/No automatic submission, payment, agreement/);
 assert.match(page,/not proof of automatic hosted feature-film generation/i);
});
test('evaluation page is self-contained, read-only and local with existing review destinations',()=>{
 assert.doesNotMatch(page.replace('href="/api/watch/tv-feed.json"','href="#explicit-reviewed-read-only-inventory"'),/<(form|input|textarea|iframe)\b|\/api\/|checkout|publishableKey/);
 assert.equal((page.match(/<script\b/g)||[]).length,1);
 assert.match(page,/<script src="\/corporate\/evaluation.js" defer>/);
 assert.match(read('public/corporate/evaluation.js'),/window\.print\(\)/);
 assert.doesNotMatch(read('public/corporate/evaluation.js'),/fetch|localStorage|XMLHttpRequest|sendBeacon/);
 for(const file of ['public/corporate/evaluation.css','public/corporate/evaluation.js','public/universe/studio-front/stream-programming.webp','public/studio-licensing/strategic-partner-one-sheet.pdf','public/studio-licensing/partner-deck.pdf','public/studio-licensing/licensee-one-sheet.pdf','public/corporate/strategic-brief.txt'])assert.ok(existsSync(new URL('../'+file,import.meta.url)),file);
});
