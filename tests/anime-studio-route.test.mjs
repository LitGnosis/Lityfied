import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import nextConfig from '../next.config.ts';
const next=nextConfig.default??nextConfig;
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('browser creator studio has exact isolated route and no public discovery of private drafts',async()=>{
 const rewrites=await next.rewrites();assert.ok(rewrites.some(r=>r.source==='/watch/studio/create'&&r.destination==='/universe/anime-studio.html'));
 const headers=await next.headers();
 for(const route of ['/watch/studio/create','/universe/anime-studio.html']){
  const h=Object.fromEntries(headers.find(r=>r.source===route).headers.map(v=>[v.key.toLowerCase(),v.value]));
  assert.match(h['content-security-policy'],/connect-src 'none'/);
  for(const token of ["default-src 'none'","script-src 'self'","img-src 'self' blob: data:","media-src 'self' blob:","worker-src 'none'","form-action 'none'","frame-ancestors 'none'"])assert.ok(h['content-security-policy'].includes(token),token);
  assert.match(h['permissions-policy'],/camera=\(\), microphone=\(\), geolocation=\(\), payment=\(\)/);
  assert.equal(h['cache-control'],'no-store');assert.equal(h['referrer-policy'],'no-referrer');assert.match(h['x-robots-tag'],/noindex/);
 }
 assert.doesNotMatch(read('public/sitemap.xml'),/\/watch\/studio\/create/);
 assert.doesNotMatch(read('public/llms.txt'),/\/watch\/studio\/create/);
});
test('only adult destinations link to the creator studio; existing kids pages stay separate',()=>{
 for(const f of ['public/universe/tv.html','public/universe/creator-channels.html','public/creator-lab/landing.html'])assert.ok(read(f).includes('/watch/studio/create'),f);
 const files=['public/universe/glowville-lanterns.html',...fs.readdirSync(new URL('../public/family/',import.meta.url),{recursive:true}).filter(x=>x.endsWith('.html')).map(x=>'public/family/'+x)];
 for(const f of files)assert.doesNotMatch(read(f),/watch\/studio\/create|anime-studio\//);
});
