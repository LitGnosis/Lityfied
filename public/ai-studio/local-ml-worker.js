// Lityfied Studio browser-local inference. No project text or notes are sent to model hosts.
// Runtime is generated at build time from the verified npm archive; no third-party JavaScript.
import {models,modelURL} from './ml-models.js';
const prompts=Object.freeze({
 draft:'Write a short paragraph about: ', rewrite:'Rewrite this text in professional language: ',
 summary:'Summarize this text in one or two sentences: ', headline:'Generate a short title for this text: '
});
const runtime=new URL('./model-runtime/transformers.min.js',import.meta.url).href;
const cacheName='lityfied-local-ml-models-v1';
let pipe=null,lane=null,busy=false,stage='';
const post=(type,values={})=>self.postMessage({type,...values});
const report=message=>post('progress',{message});
const toHex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
async function checkBlob(blob,meta){
 if(!(blob instanceof Blob)||blob.size!==meta.bytes) throw new Error('Model asset size mismatch.');
 const digest=toHex(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
 if(digest!==meta.sha256) throw new Error('Model asset checksum mismatch.');
 return blob;
}
async function assets(cfg,provided,cacheOpt){
 const blobMap=new Map();
 const selected=Array.isArray(provided)?provided:null;
 if(selected && (selected.length!==cfg.files.length||new Set(selected.map(f=>f.name)).size!==selected.length))
   throw new Error('Choose all exact model files from the list.');
 let cache=null;
 if(cacheOpt&&!selected&&self.caches) { try{cache=await caches.open(cacheName)}catch{} }
 let i=0;
 for(const meta of cfg.files){
  i++;
  const url=modelURL(cfg,meta);
  let blob;
  stage='asset '+meta.path+' ('+i+'/'+cfg.files.length+')';
  report('Verifying '+stage+' …');
  if(selected){
    const found=selected.find(file=>file.name===meta.path.split('/').at(-1));
    if(!found) throw new Error('A required model file is missing.');
    blob=await checkBlob(found,meta);
  } else {
    if(cache) {
      try{ const hit=await cache.match(url);if(hit) blob=await checkBlob(await hit.blob(),meta); }
      catch{ await cache.delete(url).catch(()=>{}); }
    }
    if(!blob) {
      const response=await fetch(url,{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
      if(!response.ok)throw new Error('Model download not available.');
      const advertised=response.headers.get('content-length');
      if(advertised&&Number(advertised)!==meta.bytes) throw new Error('Model response length changed.');
      blob=await checkBlob(await response.blob(),meta);
      if(cache) {
        try{await cache.put(url,new Response(blob,{headers:{'content-length':String(meta.bytes)}}))}catch{}
      }
    }
  }
  blobMap.set(url,blob);
 }
 return blobMap;
}
function dot(a,b) {
 if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length||!a.length)throw new Error('Invalid vectors.');
 const s=a.reduce((sum,v,i)=>sum+v*b[i],0); if(!Number.isFinite(s))throw new Error('Invalid similarity.');
 return s;
}
async function embed(texts) {
 const encoded=await pipe(texts,{pooling:'mean',normalize:true});
 const rows=encoded.tolist();
 if(!Array.isArray(rows)||rows.length!==texts.length||rows.some(row=>!Array.isArray(row)||row.length!==384||row.some(v=>!Number.isFinite(v)))) throw new Error('Invalid embeddings.');
 return rows;
}
async function generate(text,mode) {
 if(!Object.hasOwn(prompts,mode)) throw new Error('Unknown task.');
 const res=await pipe(prompts[mode]+text,{max_new_tokens:72,do_sample:false,repetition_penalty:1.15,truncation:true});
 const value=res?.[0]?.generated_text;
 if(typeof value!=='string'||!value.trim())throw new Error('Empty generated output.');
 return value.trim();
}
self.onmessage=async({data})=>{
 if(!data||busy)return; busy=true;
 try{
  if(data.type==='init'){
    if(pipe||!Object.hasOwn(models,data.kind))throw new Error('Unknown model.');
    lane=data.kind;const cfg=models[lane];
    stage='runtime';report('Loading self-hosted browser runtime…');
    const {pipeline,env}=await import(runtime);
    const weights=await assets(cfg,data.files,!!data.cacheOpt);
    data.files=null;
    // Use only checked, pinned model files. The ML library is not allowed remote model access.
    env.allowLocalModels=true;env.allowRemoteModels=false;env.localModelPath=new URL('./unavailable-models/',import.meta.url).href;
    env.useBrowserCache=false;env.useCustomCache=true;
    env.customCache={
      async match(key){
        const blob=weights.get(typeof key==='string'?key:key?.url);
        return blob?new Response(blob,{headers:{'content-length':String(blob.size)}}):undefined;
      },
      async put(){}
    };
    env.backends.onnx.wasm.wasmPaths=new URL('./model-runtime/',import.meta.url).href;
    env.backends.onnx.wasm.numThreads=1;env.backends.onnx.wasm.proxy=false;
    stage='model initialization';report('Initializing cryptographically verified model on this device…');
    pipe=await pipeline(cfg.task,cfg.id,{revision:cfg.revision,device:'wasm',dtype:cfg.dtype,local_files_only:true});
    stage='self-check';report('Running local model self-check…');
    if(lane==='writing'){if((await generate('The lantern lights the path home.','summary')).length<3)throw new Error('Writing self-check failed.');}
    else {const [q,match,other]=await embed(['fresh apples and fruit','fresh apples and fruit','engine oil and vehicle repairs']);if(dot(q,match)<=dot(q,other))throw new Error('Semantic self-check failed.');}
    weights.clear();
    post('ready');
  }else if(data.type==='generate'){
    stage='writing inference';
    if(!pipe||lane!=='writing'||typeof data.text!=='string'||!data.text.trim()||data.text.length>1500)throw new Error('Invalid writing request.');
    post('result',{text:await generate(data.text,data.mode)});
  }else if(data.type==='search'){
    stage='semantic inference';
    if(!pipe||lane!=='search'||typeof data.query!=='string'||!data.query.trim()||data.query.length>400||!Array.isArray(data.notes)||!data.notes.length||data.notes.length>24||data.notes.some(n=>typeof n!=='string'||!n.trim()||n.length>500))throw new Error('Invalid note search.');
    const [q,...vectors]=await embed([data.query,...data.notes]);
    const matches=data.notes.map((note,i)=>({note,score:dot(q,vectors[i]),index:i})).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,6);
    post('result',{matches});
  }else throw new Error('Unsupported operation.');
 }catch{
   // Error stage identifies only fixed model asset names, never user-entered text.
   post('error',{message:'Local model stopped at '+(stage||'initialization')+'. No result was generated. Retry with sufficient memory or use verified manual files.'});
 }finally{busy=false}
};
