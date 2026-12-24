import test from 'node:test';import assert from 'node:assert/strict';
import {GET} from '../app/watch/party/[[...code]]/route.ts';
const request=new Request('https://lityfied.com/watch/party');
test('private route redirects only to fixed first-party path and optional validated fragment',async()=>{
 for(const params of [{},{code:[]}]){const r=await GET(request,{params:Promise.resolve(params)});assert.equal(r.status,307);assert.equal(r.headers.get('location'),'/universe/watch-party/index.html');assert.match(r.headers.get('cache-control'),/no-store/)}
 const code='A'.repeat(24),r=await GET(request,{params:Promise.resolve({code:[code]})});assert.equal(r.headers.get('location'),'/universe/watch-party/index.html#'+code);
 for(const code of [['abc'],['//evil.test'],['A'.repeat(24),'extra']])assert.equal((await GET(request,{params:Promise.resolve({code})})).status,404);
});

test('preview guard allows only explicitly enabled exact POST watch-party route',async()=>{
 const {readFile}=await import('node:fs/promises');
 const proxy=await readFile(new URL('../proxy.ts',import.meta.url),'utf8');
 assert.match(proxy,/path === "\/api\/watch-party" && request\.method === "POST" && process\.env\.LITYFIED_WATCH_PARTY === "enabled"/);
 assert.match(proxy,/path === "\/api" \|\| path\.startsWith\("\/api\/"\)/);
});
test('actual Next middleware denies disabled watch party and all unrelated API mutations',async()=>{
 const {NextRequest}=await import('next/server.js');
 const {proxy}=await import('../proxy.ts');
 const prev=process.env.RAILWAY_MIGRATION_READONLY,flag=process.env.LITYFIED_WATCH_PARTY;
 const call=(path,method='POST')=>proxy(new NextRequest('https://lityfied.com'+path,{method}));
 try{
  process.env.RAILWAY_MIGRATION_READONLY='true';
  delete process.env.LITYFIED_WATCH_PARTY;
  assert.equal(call('/api/watch-party').status,403);
  process.env.LITYFIED_WATCH_PARTY='enabled';
  assert.equal(call('/api/watch-party').headers.get('x-middleware-next'),'1');
  for(const [path,method] of [['/api/watch-party','GET'],['/api/watch-party/other','POST'],['/api/health','POST'],['/api/checkout','POST'],['/api/webhook','POST']]){
   assert.equal(call(path,method).status,403,path);
  }
 }finally{
  if(prev===undefined)delete process.env.RAILWAY_MIGRATION_READONLY;else process.env.RAILWAY_MIGRATION_READONLY=prev;
  if(flag===undefined)delete process.env.LITYFIED_WATCH_PARTY;else process.env.LITYFIED_WATCH_PARTY=flag;
 }
});
