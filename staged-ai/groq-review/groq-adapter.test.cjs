'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {createGroqOwnerTestAdapter}=require('./groq-adapter.cjs');
const FAKE='gsk_SYNTHETIC_FIXTURE_ONLY_000';
const enabled={LITYFIED_GROQ_OWNER_TEST_ONLY:'true',LITYFIED_GROQ_FREE_ONLY_VERIFIED:'true',LITYFIED_GROQ_TEST_KEY:FAKE};
const json=(body,status=200)=>Response.json(body,{status});
const rejects=(p,code)=>assert.rejects(p,e=>e.code===code&&!String(e).includes(FAKE)&&!('cause' in e));
test('disabled by default and no credential required until gate',async()=>{
 let calls=0; const a=createGroqOwnerTestAdapter({env:{},fetchImpl:async()=>{calls++}});
 await rejects(a.text(),'OWNER_TEST_DISABLED'); assert.equal(calls,0);
});
test('both gates and valid credential required',async()=>{
 for(const env of [{...enabled,LITYFIED_GROQ_FREE_ONLY_VERIFIED:'false'},{...enabled,LITYFIED_GROQ_OWNER_TEST_ONLY:''}]) {
  await rejects(createGroqOwnerTestAdapter({env,fetchImpl:()=>assert.fail()}).text(),'OWNER_TEST_DISABLED');
 }
 await rejects(createGroqOwnerTestAdapter({env:{...enabled,LITYFIED_GROQ_TEST_KEY:'bad'},fetchImpl:()=>assert.fail()}).text(),'TEST_CREDENTIAL_MISSING');
});
test('fixed HTTPS endpoint, request size/model, synthetic input, no redirection and local caps',async()=>{
 let n=0;
 const a=createGroqOwnerTestAdapter({env:enabled,fetchImpl:async(url,opts)=>{
  n++; assert.equal(opts.headers.Authorization,'Bearer '+FAKE); assert.equal(opts.redirect,'error'); assert(opts.signal);
  if(n===1){
   assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
   const b=JSON.parse(opts.body); assert.equal(b.model,'openai/gpt-oss-20b'); assert.equal(b.max_completion_tokens,256);
   assert(!opts.body.includes('untrusted text passed by caller'));
   return json({choices:[{message:{content:'A fictional lantern glows.'}}]});
  }
  assert.equal(url,'https://api.groq.com/openai/v1/audio/transcriptions');
  assert.equal(opts.body.get('model'),'whisper-large-v3'); const file=opts.body.get('file');
  assert.equal(file.name,'synthetic-tone.wav');assert.equal(file.size,64044);
  return json({text:''});
 }});
 const result=await a.text('untrusted text passed by caller');assert.equal(result.text,'A fictional lantern glows.');assert(!JSON.stringify(result).includes(FAKE));
 await rejects(a.text(),'LOCAL_TEST_BUDGET_EXHAUSTED');
 assert.equal((await a.transcribe(Buffer.from('not supplied'))).text,'');
 await rejects(a.transcribe(),'LOCAL_TEST_BUDGET_EXHAUSTED');assert.equal(n,2);
});
for(const [status,code] of [[429,'RATE_LIMITED'],[401,'AUTHORIZATION_FAILED'],[403,'AUTHORIZATION_FAILED'],[402,'BILLING_REQUIRED'],[500,'PROVIDER_REJECTED']]){
 test('HTTP '+status+' sanitized, no fallback, further requests stopped',async()=>{
  let n=0;const a=createGroqOwnerTestAdapter({env:enabled,fetchImpl:async()=>{n++;return json({error:FAKE},status)}});
  await rejects(a.text(),code);await rejects(a.transcribe(),'OWNER_TEST_STOPPED');assert.equal(n,1);
 });
}
for(const [name,response,code] of [
 ['malformed',()=>new Response('{',{headers:{'content-type':'application/json'}}),'INVALID_RESPONSE'],
 ['wrong content type',()=>new Response('x'),'INVALID_RESPONSE'],
 ['wrong shape',()=>json({choices:[{}]}),'INVALID_OUTPUT'],
 ['echo secret',()=>json({choices:[{message:{content:FAKE}}]}),'INVALID_OUTPUT'],
 ['empty text',()=>json({choices:[{message:{content:' '}}]}),'INVALID_OUTPUT'],
 ['huge body',()=>json({text:'x'.repeat(70000)}),'RESPONSE_TOO_LARGE'],
 ['oversized output',()=>json({choices:[{message:{content:'x'.repeat(4097)}}]}),'INVALID_OUTPUT'],
]){
 test(name,async()=>rejects(createGroqOwnerTestAdapter({env:enabled,fetchImpl:async()=>response()}).text(),code));
}
test('transport exception messages suppressed',async()=>rejects(createGroqOwnerTestAdapter({env:enabled,fetchImpl:async()=>{throw new Error(FAKE)}}).text(),'PROVIDER_UNAVAILABLE'));
test('timeout sanitized',async()=>rejects(createGroqOwnerTestAdapter({env:enabled,fetchImpl:async()=>{throw new DOMException(FAKE,'TimeoutError')}}).text(),'PROVIDER_TIMEOUT'));
test('real local HTTP fixture: request/response wire with fixed destination assertion',async()=>{
 const http=require('node:http');
 const received=[];
 const server=http.createServer(async(req,res)=>{
  const chunks=[];for await(const part of req)chunks.push(part);
  received.push({path:req.url,auth:req.headers.authorization,body:Buffer.concat(chunks),type:req.headers['content-type']});
  res.setHeader('content-type','application/json');res.end(JSON.stringify(req.url==='/openai/v1/chat/completions'?{choices:[{message:{content:'A fictional sentence.'}}]}:{text:''}));
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 try {
  const port=server.address().port;
  const a=createGroqOwnerTestAdapter({env:enabled,fetchImpl:(url,opts)=>{
   const parsed=new URL(url);assert.equal(parsed.origin,'https://api.groq.com');
   // Test-only substitution; absolutely no external HTTP.
   return fetch('http://127.0.0.1:'+port+parsed.pathname,opts);
  }});
  assert.equal((await a.text()).text,'A fictional sentence.');assert.equal((await a.transcribe()).text,'');
  assert.equal(received.length,2);assert(received.every(r=>r.auth==='Bearer '+FAKE));assert(received.every(r=>!r.body.includes(FAKE)));
  assert.equal(JSON.parse(received[0].body).model,'openai/gpt-oss-20b');assert(received[1].type.startsWith('multipart/form-data; boundary='));
  assert(received[1].body.includes('whisper-large-v3'));assert(received[1].body.includes('RIFF'));
 } finally {await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()))}
});
