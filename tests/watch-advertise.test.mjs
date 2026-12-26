import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {SPONSOR_TIERS,buildSponsorBrief} from '../public/universe/watch-advertise-core.mjs';
import {houseOffersFor} from '../public/universe/watch-house-offers.mjs';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const form={tier:'episode',organization:'Example Studio & Team',placement:'Adult audio proposal (review only)',audience:'Adults interested in original audio drama',dates:'Feb 2027 UTC',budget:'To discuss',creative:'Permission to propose owned logo.',acknowledged:true};
test('existing sponsor rates and names exactly retained; email draft has fixed recipient and no paid reservation',()=>{
 const rateCard=read('src/components/SponsorRateCard.tsx'),html=read('public/universe/watch-advertise.html');
 assert.deepEqual(SPONSOR_TIERS.map(x=>[x.rate,x.unit]),[['$150','week'],['$450','episode'],['$1,500','month']]);
 for(const t of SPONSOR_TIERS){assert.ok(rateCard.includes(t.name));assert.ok(rateCard.includes(t.rate));assert.ok(html.includes(t.rate));}
 const draft=buildSponsorBrief(form);
 const link=new URL(draft.mailto);
 assert.equal(link.protocol,'mailto:');assert.equal(link.pathname,'contact@lityfied.com');
 assert.equal(link.searchParams.get('cc'),null);assert.equal(link.searchParams.get('bcc'),null);
 assert.equal(link.searchParams.get('subject'),draft.subject);
 assert.equal(link.searchParams.get('body'),draft.body);
 assert.match(draft.body,/\$450 USD \/ episode starting rate/);assert.match(draft.body,/Adult audio proposal \(review only\)/);
 assert.match(draft.body,/No inventory is reserved, campaign active, payment made, impressions or results guaranteed/);
 assert.equal(draft.status,'draft-only');assert.equal(draft.advertiserConfirmed,false);assert.equal(draft.inventoryReserved,false);assert.equal(draft.paymentMade,false);
});
test('validation rejects unknown rates/placement, missing acknowledgement and oversized drafts; field data cannot add mail headers',()=>{
 for(const raw of [{...form,tier:'special'},{...form,placement:'Lil Lit'},{...form,acknowledged:false},{...form,organization:' '},{...form,audience:'x'.repeat(301)},{...form,creative:'bad\u0000text'}])assert.throws(()=>buildSponsorBrief(raw));
 const injected=buildSponsorBrief({...form,organization:'Example&bcc=outside@example.test'});
 assert.deepEqual([...new URL(injected.mailto).searchParams.keys()],['subject','body']);
 assert.match(injected.body,/Example&bcc=outside@example\.test/);
});
test('house cards are deterministic, route-gated and restricted to existing first-party destinations',()=>{
 const a=houseOffersFor('watch','/watch'),b=houseOffersFor('watch','/watch/advertise');
 assert.deepEqual(a,b);assert.deepEqual(a.map(x=>x.href),['/books','/academy','/commercial-studio.html']);
 assert.deepEqual(houseOffersFor('mindset','/watch/live').map(x=>x.id),['books','academy']);
 assert.deepEqual(houseOffersFor('games','/watch').map(x=>x.href),['/commercial-studio.html','/shop']);
 for(const path of ['/family','/family/glowville-world/index.html','/family/lil-lit-memory/index.html','/universe/lil-lit.html','/watch/family','/watch/advertise-extra','/adult/account/index.html'])assert.deepEqual(houseOffersFor('watch',path),[]);
 assert.deepEqual(houseOffersFor('kids','/watch'),[]);assert.deepEqual(houseOffersFor('__proto__','/watch'),[]);
 const rewrites=read('next.config.ts'),appRoutes=readdirSync(new URL('../app/',import.meta.url),{recursive:true});
 assert.ok(rewrites.includes("source: '/academy'")||appRoutes.includes('academy/page.tsx'));
 assert.ok(rewrites.includes("source: '/books'")||appRoutes.includes('books/page.tsx'));
 assert.ok(rewrites.includes("source: '/shop'")||appRoutes.includes('shop/page.tsx'));
 assert.ok(read('public/commercial-studio.html').includes('brief-builder'));
});
test('advertise is no-submission, no-payment, no external script or tracking; no family navigation additions',()=>{
 const html=read('public/universe/watch-advertise.html');
 const scripts=['watch-advertise.mjs','watch-advertise-core.mjs','watch-house-offers.mjs'].map(f=>read('public/universe/'+f)).join('\n');
 assert.doesNotMatch(scripts,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|outerHTML/);
 assert.match(html,/connect-src 'none'/);assert.match(html,/form-action 'none'/);
 assert.match(html,/Public paid ad delivery, confirmed sponsor inventory and verified paid reach are not being represented as active/);
 assert.match(html,/first-party navigation cards, not paid advertising/);
 assert.match(html,/\/studio-licensing\/sponsor-one-sheet\.pdf/);assert.match(html,/\/corporate\/sponsor-campaign\.html/);
 assert.doesNotMatch(html,/<form|buy\.stripe\.com|<iframe|<script[^>]+https?:/);
 for(const f of readdirSync(new URL('../public/family/',import.meta.url),{recursive:true}).filter(x=>x.endsWith('.html')))assert.doesNotMatch(read('public/family/'+f),/watch-advertise|watch-house-offers/);
});

test('rate card sends visitors to the local sponsor inquiry with an exact allowlisted tier, never an apparent reservation',()=>{
 const rateCard=read('src/components/SponsorRateCard.tsx'),js=read('public/universe/watch-advertise.mjs');
 for(const tier of SPONSOR_TIERS)assert.ok(rateCard.includes("id: '"+tier.id+"'"));
 assert.ok(rateCard.includes("'/watch/advertise?tier=' + tier.id + '#sponsor-inquiry'"));
 assert.match(rateCard,/Prepare Sponsorship Inquiry/);assert.doesNotMatch(rateCard,/Reserve Sponsor Slot/);
 assert.match(rateCard,/No payment or reservation/);assert.match(rateCard,/Email draft instead/);
 assert.ok(rateCard.includes("return 'mailto:contact@lityfied.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)"));
 assert.doesNotMatch(rateCard,/mailto:[^?'\s]*gmail\.com/i);
 assert.match(js,/new URLSearchParams\(location.search\).getAll\('tier'\)/);
 assert.match(js,/requested.length===1&&SPONSOR_TIERS.some\(tier=>tier.id===requested\[0\]\)/);
});
