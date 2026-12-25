import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {GET,POST} from '../app/adult/api/studio/[action]/route';
import nextConfig from '../next.config';
import {studioDraftUiAdvertised} from '../lib/lityfied-studio-auth';
const keys=['ENABLE_LITYFIED_ADULT_ACCOUNTS','ENABLE_LITYFIED_HOSTED_STUDIO','ENABLE_LITYFIED_STUDIO_REVIEW','ENABLE_LITYFIED_STUDIO_DRAFT_UI','LITYFIED_ADULT_DATABASE_URL','LITYFIED_STUDIO_DATABASE_URL','LITYFIED_ADULT_AUTH_PEPPER'] as const;
test('mounted adult-only Studio API defaults to unavailable; offspring routes never link or initialize it',async()=>{
 const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  for(const k of keys)delete process.env[k];
  assert.equal(studioDraftUiAdvertised(),false);
  const base='https://lityfied.com/adult/api/studio/';
  const r=await GET(new Request(base+'status'),{params:Promise.resolve({action:'status'})});
  assert.equal(r.status,503);assert.deepEqual(await r.json(),{enabled:false,status:'unavailable'});
  assert.equal(r.headers.get('cache-control'),'no-store, private');assert.equal(r.headers.get('set-cookie'),null);
  process.env.ENABLE_LITYFIED_HOSTED_STUDIO='true';
  const gated=await GET(new Request(base+'status'),{params:Promise.resolve({action:'status'})});assert.equal(gated.status,503);
  process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS='true';
  const missing=await POST(new Request(base+'save-draft',{method:'POST',body:'{}'}),{params:Promise.resolve({action:'save-draft'})});assert.equal(missing.status,503);
  // Both future flags present cannot enable a shared account/studio login.
  process.env.LITYFIED_ADULT_DATABASE_URL='postgresql://fixture:fixture@example.invalid/adult';
  process.env.LITYFIED_STUDIO_DATABASE_URL='postgresql://fixture:other@example.invalid/adult';
  process.env.LITYFIED_ADULT_AUTH_PEPPER='x'.repeat(48);
  process.env.ENABLE_LITYFIED_STUDIO_DRAFT_UI='true';assert.equal(studioDraftUiAdvertised(),false);
  const shared=await GET(new Request(base+'status'),{params:Promise.resolve({action:'status'})});assert.equal(shared.status,503);
  // Invalid database scope returns before constructing a connection pool.
  process.env.LITYFIED_STUDIO_DATABASE_URL='postgresql://studio:fixture@example.invalid/wrong';
  const scope=await GET(new Request(base+'status'),{params:Promise.resolve({action:'status'})});assert.equal(scope.status,503);assert.equal(studioDraftUiAdvertised(),false);
  process.env.LITYFIED_STUDIO_DATABASE_URL='postgresql://studio:fixture@example.invalid/adult';
  delete process.env.ENABLE_LITYFIED_STUDIO_DRAFT_UI;assert.equal(studioDraftUiAdvertised(),false);
  process.env.ENABLE_LITYFIED_STUDIO_DRAFT_UI='true';assert.equal(studioDraftUiAdvertised(),true);
 }finally{for(const k of keys){if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k];}}
 const headers=await nextConfig.headers!();const api=headers.find(h=>h.source==='/adult/api/:path*');assert.ok(api?.headers.some(h=>h.key==='Cache-Control'&&h.value.includes('no-store')));
 const files=['public/universe/glowville-lanterns.html',...fs.readdirSync('public/family',{recursive:true}).filter(x=>typeof x==='string'&&x.endsWith('.html')).map(x=>'public/family/'+x)];
 for(const file of files)assert.doesNotMatch(fs.readFileSync(file,'utf8'),/\/adult\/api\/studio|ENABLE_LITYFIED_HOSTED_STUDIO|\/adult\/studio\//,file);
 for(const file of ['public/universe/tv.html','public/universe/anime-studio.html','public/universe/creator-channels.html','public/sitemap.xml'])assert.doesNotMatch(fs.readFileSync(file,'utf8'),/\/adult\/api\/studio|\/adult\/studio\//,file);
});
