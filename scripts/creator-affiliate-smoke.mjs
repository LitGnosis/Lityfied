import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { creatorAffiliateOffer, verifiedCreatorAffiliateOffer, clipperGuildEndpoints, promoterAffiliateApproval, worldwideChannelListings, worldwideChannelUrl } from '../public/config/live-endpoints.js';
const read = path => readFileSync(new URL('../'+path, import.meta.url),'utf8');
const exact = verifiedCreatorAffiliateOffer();
assert.deepEqual(exact, {signupUrl:'https://litgnosis.gumroad.com/affiliates',productUrl:'https://litgnosis.gumroad.com/l/xwxgsz',offerLabel:'Lit Gnosis Sovereign Foundations – Digital Edition (US$19)',commissionPercent:50});
assert.equal(creatorAffiliateOffer.approved,true);
const {release,safeRelease}=createRequire(import.meta.url)('./partners/gumroad-bundle.cjs');
assert.equal(release.commission,exact.commissionPercent);
assert.equal(release.priceUsd,19);
assert.equal(safeRelease().product,exact.productUrl);
assert.equal(safeRelease().application,exact.signupUrl);
assert.equal(creatorAffiliateOffer.verifiedOn,'2026-12-25');
assert.equal(clipperGuildEndpoints.AFFILIATE_SIGNUP_URL,exact.signupUrl);
assert.deepEqual(clipperGuildEndpoints.RAW_CLIPPING_DRIVE_URL,{approvedPublicKit:false,url:''});
assert.equal(promoterAffiliateApproval.termsAndFulfillmentVerified,false);
const partners=read('public/universe/partners.html');
assert.ok(partners.includes(`href="${exact.signupUrl}"`));
assert.ok(partners.includes(`href="${exact.productUrl}"`));
const clippers=read('public/clippers.html');
assert.match(clippers,/id="offerLink"[^>]*hidden>Apply on Gumroad \(18\+\)/);
assert.match(clippers,/The raw-footage vault isn’t publicly available/);
assert.match(clippers,/No fan page or ad payout is authorized/);
assert.doesNotMatch(clippers,/\$27|proposed 50%/);
assert.match(clippers,/Use only your own assigned referral link and disclose the affiliate relationship/);
const component=read('public/components/ClipperGuildPortal.js');
assert.match(component,/clipperGuildEndpoints\.AFFILIATE_SIGNUP_URL === merchant\.signupUrl/);
assert.match(component,/product referral, not video ad revenue or permission to clip footage/);
assert.match(component,/Applying does not guarantee approval, earnings or payment/);
const guildComponent=read('public/components/CreatorAffiliateGuild.js');
assert.match(guildComponent,/Product referrals are separate from clipping rights, Creator Co-Op compensation, reviews and video ad revenue/);
// Execute the actual adult component modules with a minimal DOM; no provider
// navigation, account registration, storage, or network request is permitted.
let requests=0;
const oldFetch=globalThis.fetch;
globalThis.fetch=()=>{requests++;throw new Error('unexpected fetch');};
const makeEl=(hidden=false)=>({hidden,textContent:'',href:'',value:'',addEventListener(){},removeAttribute(){},focus(){}});
async function execute(source,config,ids){
  const elements=new Map(Object.entries(ids));
  globalThis.document={getElementById:id=>elements.get(id)||null};
  const cfg='data:text/javascript;charset=utf-8,'+encodeURIComponent(config);
  const code=source.replace("'/config/live-endpoints.js'",JSON.stringify(cfg));
  await import('data:text/javascript;charset=utf-8,'+encodeURIComponent(code));
  return elements;
}
try {
  const config=read('public/config/live-endpoints.js');
  const clipIds=()=>Object.fromEntries(['clipperForm','vaultLink','vaultStatus','offerLink','offerStatus','status','clipboard','output','draft','mail','copy','clear'].map(id=>[id,makeEl(id==='vaultLink'||id==='offerLink'||id==='clipperForm')]));
  const live=await execute(component,config,clipIds());
  assert.equal(live.get('offerLink').hidden,false);
  assert.equal(live.get('offerLink').href,exact.signupUrl);
  assert.match(live.get('offerStatus').textContent,/50% commission.*US\$19.*not video ad revenue/);
  assert.equal(live.get('vaultLink').hidden,true);
  assert.equal(live.get('vaultLink').href,'');
  assert.equal(live.get('clipperForm').hidden,false);
  const closed=await execute(component,config.replace('approved: true,','approved: false,'),clipIds());
  assert.equal(closed.get('offerLink').hidden,true);
  assert.equal(closed.get('offerLink').href,'');
  assert.equal(closed.get('vaultLink').hidden,true);
  const guildIds={'offer-status':makeEl(),'offer-active':makeEl(true),'offer-apply':makeEl()};
  const guild=await execute(guildComponent,config,guildIds);
  assert.equal(guild.get('offer-active').hidden,false);
  assert.equal(guild.get('offer-apply').href,exact.signupUrl);
  assert.match(guild.get('offer-status').textContent,/50% commission.*US\$19.*separate from clipping rights/);
  assert.equal(requests,0);
} finally {delete globalThis.document;globalThis.fetch=oldFetch;}
const valid={approved:true,provider:'gumroad',commissionPercent:50,offerLabel:'Test product',verifiedOn:'2026-12-18',signupUrl:'https://lityfied-test.gumroad.com/affiliates',productUrl:'https://lityfied-test.gumroad.com/l/test-product'};
assert.equal(verifiedCreatorAffiliateOffer(valid)?.commissionPercent,50);
for(const props of [
  {approved:false},{commissionPercent:49},{commissionPercent:'50'},{verifiedOn:'2039-01-01'},{verifiedOn:'2026-02-30'},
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
  assert.doesNotMatch(html,/channel-matrix|CreatorAffiliateGuild|creator-affiliate|#affiliate-onboarding|ClipperGuildPortal|litgnosis\.gumroad\.com|\/clippers/);
}
console.log('Creator affiliate: exact adult product referral; strict invalid-offer controls; closed raw vault and separate promoter gate; ten locales; listing categories and family isolation pass');
