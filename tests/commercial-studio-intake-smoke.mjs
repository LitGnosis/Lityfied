import assert from 'node:assert/strict';import vm from 'node:vm';import {stripTypeScriptTypes} from 'node:module';import {createHmac} from 'node:crypto';
import {readFile} from 'node:fs/promises';
const [JS,HTML,ROUTE,POLICY]=await Promise.all(['../public/universe/studio-inquiry-intake.js','../public/commercial-studio.html','../app/api/inquiries/commercial/route.ts','../app/api/inquiries/policy.ts'].map(path=>readFile(new URL(path,import.meta.url),'utf8')));
assert.match(HTML,/studio-intake-form[^>]* hidden/);assert.match(HTML,/mailto:litgnosisllc@gmail.com/);
const source = POLICY.replace(/^import .*;\n/m,'').replace(/\bexport /g,'');
const parser = new Function('createHmac',stripTypeScriptTypes(source)+'\nreturn {ORIGIN,MAX_BYTES,normalize,fingerprint,readLimited};')(createHmac);
let calls=0,ack='received';const SQL=()=>async()=>{calls++;return [{acceptance:ack}]};
const routeSource=ROUTE.replace(/^import .*;\n/gm,'').replace(/\bexport /g,'');
const route=new Function('neon','ORIGIN','MAX_BYTES','normalize','fingerprint','readLimited',stripTypeScriptTypes(routeSource)+'\nreturn {GET,POST};')(SQL,...Object.values(parser));
const req=()=>new Request('https://lityfied.com/api/inquiries/commercial',{method:'POST',headers:{origin:'https://lityfied.com','sec-fetch-site':'same-origin','content-type':'application/json'},body:JSON.stringify({kind:'licensing',email:'tester@example.org',organization:'QA',country:'US',details:'[Commercial Studio] Synthetic preview fixture, no prospect.',website:'',adultRepresentative:true,consent:true})});
delete process.env.ENABLE_LITYFIED_COMMERCIAL_INTAKE;assert.equal((await route.GET().json()).enabled,false);assert.equal((await route.POST(req())).status,503);assert.equal(calls,0);
process.env.ENABLE_LITYFIED_COMMERCIAL_INTAKE='true';process.env.LITYFIED_INQUIRY_DATABASE_URL='isolated-memory-fixture';process.env.LITYFIED_INQUIRY_DEDUP_SECRET='fixed-test-secret-with-32-plus-characters';
assert.equal((await route.GET().json()).enabled,true);let rr=await route.POST(req());assert.equal(rr.status,202);assert.equal((await rr.json()).status,'received_for_review');ack='duplicate';assert.equal((await route.POST(req())).status,202);ack='full';assert.equal((await route.POST(req())).status,429);ack='broken';assert.equal((await route.POST(req())).status,503);
function setup(enabled,rc){
 const button={disabled:false};const state={textContent:''};let callback,reset=0,post=0,submitted=null;
 const fields={organization:'QA Studio',email:'test@example.org',country:'us',details:'A synthetic test of the buyer form.',website:'',adult:'on',consent:'on'};
 const form={hidden:true,querySelector:()=>button,addEventListener:(_,f)=>{callback=f},reportValidity:()=>true,reset:()=>{reset++}};
 const document={querySelector:()=>({querySelector:x=>x==='form'?form:state})};
 const fetch=async(url,options)=>{assert.equal(url,'/api/inquiries/commercial');if(options.method==='POST'){post++;submitted=JSON.parse(options.body);return {status:rc,json:async()=>({status:rc===202?'received_for_review':'other'})};}return {ok:true,json:async()=>({enabled})};};
 vm.runInNewContext(JS,{document,fetch,FormData:class {get(x){return fields[x]}}});
 return {form,state,callback,values:()=>({reset,post,submitted})};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));const skip=setup(false,202);await flush();assert.equal(skip.form.hidden,true);await skip.callback({preventDefault(){}});assert.equal(skip.values().post,0);
const ok=setup(true,202);await flush();assert.equal(ok.form.hidden,false);await ok.callback({preventDefault(){}});assert.equal(ok.values().post,1);assert.equal(ok.values().reset,1);assert.equal(ok.values().submitted.country,'US');assert.match(ok.state.textContent,/Inquiry received/);
const no=setup(true,503);await flush();await no.callback({preventDefault(){}});assert.equal(no.values().reset,0);assert.match(no.state.textContent,/could not confirm/);
console.log('Passed: off/no-write; active receipt; identical retry receipt; bounded queue; provider failure; fallback preserved; browser DOM model off/success/failure');