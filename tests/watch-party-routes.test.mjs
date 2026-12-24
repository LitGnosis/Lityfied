import test from 'node:test';import assert from 'node:assert/strict';
import {GET} from '../app/watch/party/[[...code]]/route.ts';
const request=new Request('https://lityfied.com/watch/party');
test('private route redirects only to fixed first-party path and optional validated fragment',async()=>{
 for(const params of [{},{code:[]}]){const r=await GET(request,{params:Promise.resolve(params)});assert.equal(r.status,307);assert.equal(r.headers.get('location'),'/universe/watch-party/index.html');assert.match(r.headers.get('cache-control'),/no-store/)}
 const code='A'.repeat(24),r=await GET(request,{params:Promise.resolve({code:[code]})});assert.equal(r.headers.get('location'),'/universe/watch-party/index.html#'+code);
 for(const code of [['abc'],['//evil.test'],['A'.repeat(24),'extra']])assert.equal((await GET(request,{params:Promise.resolve({code})})).status,404);
});
