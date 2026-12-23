// Static pinned runtime/model loaders. No credentials or hosted inference endpoints.
// License: runtime and pretrained weights are Apache 2.0; see links in writing.js.
const RUNTIME = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.web.min.js';
const models=Object.freeze({
 writing:{task:'text2text-generation', id:'Xenova/flan-t5-small', revision:'624f447d2e4e10577e67289135979432d103bbf1'},
 search:{task:'feature-extraction', id:'Xenova/all-MiniLM-L6-v2', revision:'cb3d680149bf9a3209564e1b27ab3bb355b65707'}
});
const prompts=Object.freeze({
 draft: 'Write a short paragraph about: ',
 rewrite: 'Rewrite this text in professional language: ',
 summary: 'Summarize this text in one or two sentences: ',
 headline: 'Generate a short title for this text: '
});
let pipe=null, lane=null, busy=false;
const post=(type,message={})=>self.postMessage({type,...message});
function dot(a,b) {
 if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length||!a.length) throw new Error('Invalid vectors.');
 const s=a.reduce((total,x,i)=>total+x*b[i],0);
 if(!Number.isFinite(s)) throw new Error('Invalid similarity.');
 return s;
}
async function embed(texts) {
 const encoded=await pipe(texts,{pooling:'mean',normalize:true});
 const rows=encoded.tolist();
 if(!Array.isArray(rows)||rows.length!==texts.length||rows.some(row=>!Array.isArray(row)||row.length!==384||row.some(v=>!Number.isFinite(v)))) throw new Error('Invalid embeddings.');
 return rows;
}
async function draft(text,mode) {
 if(!Object.hasOwn(prompts,mode)) throw new Error('Task unavailable.');
 const result=await pipe(prompts[mode]+text,{max_new_tokens:96,do_sample:false,repetition_penalty:1.15,truncation:true});
 const value=result?.[0]?.generated_text;
 if(typeof value!=='string'||!value.trim()) throw new Error('Empty model output.');
 return value.trim();
}
self.onmessage=async({data})=>{
 if(!data||busy) return;
 busy=true;
 try{
  if(data.type==='init') {
   if(pipe||!Object.hasOwn(models,data.kind)) throw new Error('Unknown model.');
   lane=data.kind; const cfg=models[lane];
   post('progress',{message:'Loading pinned runtime…'});
   // Import only after the user explicitly opts in.
   const {pipeline,env}=await import(RUNTIME);
   env.allowLocalModels=false;
   env.allowRemoteModels=true;
   env.useBrowserCache=true;
   env.backends.onnx.wasm.numThreads=1;
   env.backends.onnx.wasm.proxy=false;
   // Only model-specific static resources are requested, with no user content.
   pipe=await pipeline(cfg.task,cfg.id,{revision:cfg.revision,device:'wasm',dtype:'q8',progress_callback:x=>{
    if(x?.status==='progress'&&Number.isFinite(x.progress)) post('progress',{message:'Downloading model resource: '+Math.round(x.progress)+'% (each file).'});
    else if(x?.status==='initiate') post('progress',{message:'Fetching model and tokenizer files…'});
   }});
   env.allowRemoteModels=false;
   post('progress',{message:'Running local model self-check…'});
   if(lane==='writing') {
    const proof=await draft('The lantern lights the path home.','summary');
    if(!proof||proof.length<3) throw new Error('Writing self-check failed.');
   } else {
    const [q,match,other]=await embed(['fresh apples and fruit','fresh apples and fruit','engine oil and vehicle repairs']);
    if(!(dot(q,match)>dot(q,other))) throw new Error('Embedding self-check failed.');
   }
   post('ready');
  } else if(data.type==='generate') {
   if(!pipe||lane!=='writing'||typeof data.text!=='string'||!data.text.trim()||data.text.length>1500) throw new Error('Writing input invalid.');
   const value=await draft(data.text,data.mode);
   post('result',{text:value});
  } else if(data.type==='search') {
   if(!pipe||lane!=='search'||typeof data.query!=='string'||!data.query.trim()||data.query.length>400||!Array.isArray(data.notes)||!data.notes.length||data.notes.length>24||data.notes.some(n=>typeof n!=='string'||!n.trim()||n.length>500)) throw new Error('Search input invalid.');
   const [q,...vectors]=await embed([data.query,...data.notes]);
   const matches=data.notes.map((note,i)=>({note,score:dot(q,vectors[i]),index:i})).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,6);
   post('result',{matches});
  } else throw new Error('Unsupported operation.');
 } catch {
  // Never expose proprietary input or use fake fallback output.
  post('error',{message:'The local model could not complete the requested operation. No result was generated. Retry with a compatible browser, sufficient memory and a working asset connection.'});
 } finally {busy=false}
};
