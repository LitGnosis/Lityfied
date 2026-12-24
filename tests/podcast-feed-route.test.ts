import test from 'node:test';
import assert from 'node:assert/strict';
import {GET} from '../app/feed/podcast/route';
test('fixed public feed proxy rejects malformed/unbounded feed and coalesces valid refresh',async()=>{
 const old=globalThis.fetch;let calls=0,mode='bad';
 globalThis.fetch=async(input,init)=>{
  calls++;assert.equal(input,'https://litgnosis.com/podcast.xml');assert.equal(init?.redirect,'error');assert.equal(init?.cache,'no-store');
  const body=mode==='bad'?'<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///secret">]><rss/>':mode==='oversized'?'x'.repeat(513*1024):'<rss version="2.0"><channel><title>L.I.T. Tactical Dispatch</title></channel></rss>';
  return new Response(body,{headers:{'Content-Type':'application/rss+xml'}});
 };
 try{
  assert.equal((await GET()).status,503);mode='oversized';assert.equal((await GET()).status,503);
  mode='good';const [a,b]=await Promise.all([GET(),GET()]);assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(calls,3);assert.equal(a.headers.get('Content-Type'),'text/plain; charset=utf-8');
  assert.equal((await GET()).status,200);assert.equal(calls,3);
 }finally{globalThis.fetch=old;}
});
