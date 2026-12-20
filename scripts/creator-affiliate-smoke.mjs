import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creatorAffiliateOffer, verifiedCreatorAffiliateOffer, worldwideChannelListings, worldwideChannelUrl } from '../public/config/live-endpoints.js';
const read = path => readFileSync(new URL('../'+path, import.meta.url),'utf8');
assert.equal(verifiedCreatorAffiliateOffer(),null);
assert.equal(creatorAffiliateOffer.approved,false);
const valid={payoutCleared:true,approved:true,provider:'gumroad',commissionPercent:50,offerLabel:'Test product',verifiedOn:'2026-12-18',signupUrl:'https://lityfied-test.gumroad.com/affiliates',productUrl:'https://lityfied-test.gumroad.com/l/test-product'};
assert.equal(verifiedCreatorAffiliateOffer(valid)?.commissionPercent,50);
for(const props of [
  {payoutCleared:false},{approved:false},{commissionPercent:49},{commissionPercent:'50'},{verifiedOn:'2039-01-01'},{verifiedOn:'2026-02-30'},
  {signupUrl:'https://gumroad.com/affiliates'},{signupUrl:'https://alias.gumroad.com/affiliates'},
  {signupUrl:'https://lityfied-test.gumroad.com/affiliates?redirect=https://example.com'},
  {productUrl:'https://lityfied-test.gumroad.com/l/test-product#checkout'},
  {productUrl:'https://lityfied-test.gumroad.com.evil.invalid/l/test-product'},
  {signupUrl:'http://lityfied-test.gumroad.com/affiliates'},{offerLabel:'  '},
]) assert.equal(verifiedCreatorAffiliateOffer({...valid,...props}),null);
for(const [key,entry] of Object.entries(worldwideChannelListings)) {
  assert.equal(Boolean(worldwideChannelUrl(key)),entry.released,key);
}
assert.equal(worldwideChannelUrl('spotifyDispatch'),null);
assert.equal(worldwideChannelUrl('spotifyDispatch',{released:true,url:'https://creators.spotify.com/'}),null);
assert.equal(worldwideChannelUrl('youtubeLitGnosis',{released:true,url:'https://youtube.com/watch?v=generic'}),null);
assert.equal(worldwideChannelUrl('telegram',{released:true,url:'https://t.me/+or-private-invite'}),null);
assert.equal(worldwideChannelUrl('whatsAppChannel',{released:true,url:'https://www.whatsapp.com/'}),null);
assert.equal(worldwideChannelUrl('kickJoey',{released:true,url:'https://kick.com/login'}),null);
assert.equal(worldwideChannelUrl('fake',{released:true,url:'https://youtube.com/@test'}),null);
const guild=read('public/universe/guild.html');
assert.match(guild,/id="affiliate-onboarding"/);
assert.match(guild,/70% creator \/ 30% Lityfied/);
assert.doesNotMatch(guild,/50%/);
assert.doesNotMatch(guild,/<form|<iframe/);
for(const locale of ['en','es','pt','fr','hi','ja','ar','de','ko','id']) {
  assert.ok(read(`public/kits/creator/${locale}.txt`).includes('https://lityfied.com/books'));
  assert.ok(guild.includes(`/kits/creator/${locale}.txt`));
}
const matrix=read('public/channel-matrix.html');
const n=matrix.indexOf('id="not-verified"');
assert.ok(n>0);
assert.equal([...matrix.slice(n).matchAll(/href="https?:/g)].length,1);
assert.match(matrix,/Spotify: narrated books/);
assert.match(matrix,/not a Tactical Dispatch podcast listing/);
assert.match(matrix,/https:\/\/podcasts\.apple\.com\//);
assert.match(matrix,/https:\/\/music\.amazon\.in\//);
for (const f of ['public/universe/lil-lit.html','public/lil-lit.html','public/glowville-game.html']) {
  let html;
  try { html=read(f); } catch (error) { if(error.code!=='ENOENT') throw error; continue; }
  assert.doesNotMatch(html,/channel-matrix|CreatorAffiliateGuild|creator-affiliate|#affiliate-onboarding/);
}
console.log('Creator affiliate: closed by default; strict test offer; ten locales; listing categories and family isolation pass');
