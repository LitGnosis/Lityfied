'use strict';
// Prepare static browser ML runtime from the exact official npm archive. No model weights.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const SHA512='tsTk4zVjImqdqjS8/AOZg2yNLd1z9S5v+7oUPpXaasDRwEDhB+xnglK1k5cad26lL5/ZIaeREgWWy0bs9y9pPA==';
const files={
 'package/dist/transformers.min.js':['transformers.min.js','aa5002b70e789798da263f5f99c62bd3e8fcd0c119258a493c40c180648365fa'],
 'package/dist/ort-wasm-simd-threaded.jsep.mjs':['ort-wasm-simd-threaded.jsep.mjs','08fb86ec433c78bfb032c5d84a68b8e8e5a8d81268fa39e24314179a5767a5b9'],
 'package/dist/ort-wasm-simd-threaded.jsep.wasm':['ort-wasm-simd-threaded.jsep.wasm','c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39'],
 'package/LICENSE':['TRANSFORMERS-LICENSE.txt',null]
};
const dir=path.resolve(__dirname,'../public/ai-studio/model-runtime');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'lityfied-ml-runtime-'));
function digest(bytes,algorithm,encoding){return createHash(algorithm).update(bytes).digest(encoding)}
const run=(bin,args,opts={})=>{const r=spawnSync(bin,args,{maxBuffer:32*1024*1024,...opts});if(r.status!==0||r.error)throw Error('Pinned runtime preparation failed: '+bin+' (status '+r.status+')');return r.stdout};
try{
 const input=process.env.LOCAL_ML_PINNED_ARCHIVE||path.join(tmp,'huggingface-transformers-3.8.1.tgz');
 if(!process.env.LOCAL_ML_PINNED_ARCHIVE)run('npm',['pack','@huggingface/transformers@3.8.1','--ignore-scripts','--cache',path.join(tmp,'npm-cache'),'--pack-destination',tmp],{stdio:'inherit',timeout:180000});
 if(digest(fs.readFileSync(input),'sha512','base64')!==SHA512)throw Error('Pinned Transformers.js package integrity mismatch.');
 const prepared=[];
 for(const [entry,[name,sha]] of Object.entries(files)){
  const bytes=run('tar',['-xOf',input,entry],{timeout:60000});
  if(!bytes.length||(sha&&digest(bytes,'sha256','hex')!==sha))throw Error('Runtime asset integrity mismatch: '+name);
  prepared.push([name,bytes]);
 }
 fs.mkdirSync(dir,{recursive:true});
 for(const [name,bytes] of prepared){const target=path.join(dir,name);const part=target+'.tmp';fs.writeFileSync(part,bytes);fs.renameSync(part,target)}
 console.log('Verified Transformers.js 3.8.1 browser runtime prepared (no model weights, no paid API).');
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
