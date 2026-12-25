import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WAN_HOST,validateUploadPath,validateResult,generateWanDemo} from '../public/creator-lab/wan-demo-core.mjs';
const hash='a'.repeat(64),path='/tmp/gradio/'+hash+'/reference.png',result=WAN_HOST+'/gradio_api/file=/tmp/gradio/'+hash+'/shot.mp4',id='b'.repeat(32);
const file=new Blob([new Uint8Array([137,80,78,71])],{type:'image/png'});
const input={file,prompt:'Original character turns her head',duration:3.5,seed:12,consent:true};
const mp4=new Uint8Array([0,0,0,16,102,116,121,112,105,115,111,109]);
const response=(body,headers={})=>new Response(body,{headers});
function driver({url=result,event='complete',status=200}={}){
 const calls=[];return {calls,fetcher:async (target,options)=>{
  calls.push({target,options});
  if(calls.length===1)return response(JSON.stringify([path]),{'content-type':'application/json'});
  if(calls.length===2)return new Response(JSON.stringify({event_id:id}),{status,headers:{'content-type':'application/json'}});
  if(calls.length===3)return response('event: heartbeat\r\ndata: null\r\n\r\nevent: '+event+'\r\ndata: '+JSON.stringify([{url},12])+'\r\n\r\n',{'content-type':'text/event-stream'});
  if(calls.length===4)return response(mp4,{'content-type':'video/mp4'});
  throw Error('extra request');
 }};
}
test('Wan opt-in uploads exactly one local image and downloads only a validated MP4',async()=>{
 const d=driver(),blob=await generateWanDemo(input,d.fetcher);assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),mp4);assert.equal(blob.type,'video/mp4');
 assert.equal(d.calls.length,4);assert.deepEqual(d.calls.map(c=>c.target),[WAN_HOST+'/gradio_api/upload',WAN_HOST+'/gradio_api/call/generate_video',WAN_HOST+'/gradio_api/call/generate_video/'+id,result]);
 assert(d.calls[0].options.body instanceof FormData);assert.equal(d.calls[0].options.body.get('files').name,'reference.png');
 const data=JSON.parse(d.calls[1].options.body).data;assert.equal(data[1],input.prompt);assert.equal(data[4],3.5);assert.equal(data[7],12);assert.equal(data[8],false);
 for(const c of d.calls){assert.equal(c.options.credentials,'omit');assert.equal(c.options.redirect,'error');}
});
test('No data leaves before explicit consent and valid short-clip inputs',async()=>{
 for(const bad of [{consent:false},{prompt:' '},{duration:6},{seed:-1},{file:new Blob(['x'],{type:'image/svg+xml'})}]){const d=driver();await assert.rejects(generateWanDemo({...input,...bad},d.fetcher));assert.equal(d.calls.length,0);}
});
test('Quota or provider failure does not retry, and hostile output links are rejected',async()=>{
 for(const x of [{status:429},{event:'error'},{url:'https://example.org/shot.mp4'},{url:WAN_HOST+'/gradio_api/file=/tmp/gradio/'+hash+'/../shot.mp4'},{url:result+'?token=abc'}]){const d=driver(x);await assert.rejects(generateWanDemo(input,d.fetcher));assert(d.calls.length<=3);}
 for(const x of ['/etc/passwd','/tmp/gradio/'+hash+'/../file.png'])assert.throws(()=>validateUploadPath(x));
 assert.throws(()=>validateResult('https://example.org/file.mp4'));
});
test('Slow-loading module cannot lose an early reference selection before listeners exist',async()=>{
 const fs=await import('node:fs/promises');
 const demo=await fs.readFile(new URL('../public/creator-lab/wan-demo.html',import.meta.url),'utf8');
 const bridge=await fs.readFile(new URL('../public/creator-lab/motion-bridge.html',import.meta.url),'utf8');
 assert.match(demo,/id="wan-image" disabled/);assert.match(bridge,/id="reference" type="file" disabled/);
 const code=await fs.readFile(new URL('../public/creator-lab/wan-demo.mjs',import.meta.url),'utf8');
 assert.match(code,/enable\(\);\s*$/);
});
