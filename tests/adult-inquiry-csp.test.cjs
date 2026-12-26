'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const config=require('../next.config.ts').default;
const cases=['licensing','wholesale','events'];
const policy="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
test('adult business intake canonical and direct aliases share least privilege policy',async()=>{
 const headers=await config.headers();
 for(const slug of cases){
  for(const route of ['/'+slug,'/universe/'+slug+'.html']){
   const match=headers.filter(h=>h.source===route);
   assert.equal(match.length,1,route);
   const h=Object.fromEntries(match[0].headers.map(x=>[x.key.toLowerCase(),x.value]));
   assert.equal(h['content-security-policy'],policy,route);
   assert.equal(h['referrer-policy'],'no-referrer');
   assert.equal(h['permissions-policy'],'camera=(), microphone=(), geolocation=(), payment=()');
  }
  const html=fs.readFileSync('public/universe/'+slug+'.html','utf8');
  assert.match(html,new RegExp('<section hidden data-inquiry-kind="'+slug+'"'));
  assert.match(html,/src="\/universe\/inquiry-intake\.js"/);
  assert.ok(html.includes('href="mailto:'+('contact@lityfied.com')+'?'),slug);
  assert.doesNotMatch(html,/<form\b|<script\b(?![^>]*\bsrc=)[^>]*>|<style\b|<[^>]+\s(?:style|on\w+)\s*=/i);
 }
});
test('inquiry CSP does not alter family deny-all policy or add challenge providers',async()=>{
 const h=await config.headers();
 for(const route of ['/lil-lit','/watch/kids','/universe/glowville-lanterns.html','/family/glowville-world/:path*']){
  const item=h.find(x=>x.source===route);assert.ok(item,route);
  const c=item.headers.find(x=>x.key==='Content-Security-Policy').value;
  assert.match(c,/connect-src 'none'/);assert.doesNotMatch(c,/turnstile|cloudflare\.com|inquiries/);
 }
 assert.doesNotMatch(policy,/unsafe-inline|unsafe-eval|\*|https?:|turnstile|cloudflare/);
});

test('adult Guild retains first-party kit fetch and local draft without intake',async()=>{
 const headers=await config.headers();
 for(const route of ['/guild','/universe/guild.html']){
  const found=headers.filter(h=>h.source===route);assert.equal(found.length,1,route);
  const h=Object.fromEntries(found[0].headers.map(x=>[x.key.toLowerCase(),x.value]));
  assert.equal(h['content-security-policy'],policy);
  assert.equal(h['referrer-policy'],'no-referrer');
  assert.equal(h['permissions-policy'],'camera=(), microphone=(), geolocation=(), payment=()');
 }
 const html=fs.readFileSync('public/universe/guild.html','utf8'),js=fs.readFileSync('public/components/CreatorAffiliateGuild.js','utf8');
 assert.match(html,/src="\/components\/CreatorAffiliateGuild\.js"/);
 assert.doesNotMatch(html,/<form\b|data-inquiry-kind|<script\b(?![^>]*\bsrc=)[^>]*>|<style\b|<[^>]+\s(?:style|on\w+)\s*=/i);
 assert.match(js,/fetch\(`\/kits\/creator\/\$\{lang\}\.txt`/);
 assert.match(js,/mailto:/);assert.doesNotMatch(js,/\/api\/inquiries|method:\s*['"]POST|localStorage|sessionStorage/);
});

test('adult affiliate application uses exact verified merchant offer and closed raw vault',()=>{
 const {execFileSync}=require('node:child_process');
 const output=execFileSync(process.execPath,['scripts/creator-affiliate-smoke.mjs'],{encoding:'utf8'});
 assert.match(output,/exact adult product referral/);
});
