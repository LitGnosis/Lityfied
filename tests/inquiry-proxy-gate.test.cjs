'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../proxy.ts'),'utf8');
const proxy=Function('NextResponse','process',source
 .replace(/^import .*;$/m,'')
 .replaceAll('request: NextRequest', 'request')
 .replace('export function proxy(request)', 'function proxy(request)')
 .replace(/^export const config = .*;$/m,'')+'\nreturn proxy;');
const response={next:()=>({status:200,headers:new Map()}),json:(_payload,options)=>options};
function call(method,pathname,flag,readonly='true'){
 return proxy(response,{env:{RAILWAY_MIGRATION_READONLY:readonly,ENABLE_LITYFIED_INQUIRIES:flag}})({method,headers:new Headers({'Host':'lityfied.com'}),nextUrl:{pathname,search:''}});
}
test('exact read-only intake GET is always available; POST requires exact true',()=>{
 for(const flag of [undefined,'false','TRUE',' true','true']){
  assert.equal(call('GET','/api/inquiries',flag).status,200);
  assert.equal(call('POST','/api/inquiries',flag).status,flag==='true'?200:403);
 }
 assert.equal(call('GET','/api/inquiries').headers.get('X-Robots-Tag'),'noindex, nofollow');
});
test('lookalikes and all other intake methods remain blocked',()=>{
 for(const path of ['/api/inquiries/','/api/inquiries-extra','/api/inquiries/child','/api/Inquiries','/api/inquir%69es'])
  for(const method of ['GET','POST']) assert.equal(call(method,path,'true').status,403);
 for(const method of ['HEAD','OPTIONS','PUT','PATCH','DELETE']) assert.equal(call(method,'/api/inquiries','true').status,403);
});
test('preserves other preview blocks and existing public reads',()=>{
 for(const path of ['/api','/api/checkout','/api/stripe/webhook','/api/fulfillment','/api/health'])
  for(const method of ['GET','HEAD','POST']) assert.equal(call(method,path,'true').status,403);
 assert.equal(call('POST','/licensing','true').status,403);
 for(const method of ['GET','HEAD']) assert.equal(call(method,'/licensing','true').status,200);
 assert.equal(call('POST','/api/checkout','false','false').status,200);
});