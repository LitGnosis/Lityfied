/* A dedicated worker isolates one session and model; no stored or uploaded input. */
import { readVerifiedPack,readCMU,englishToIPA,tokenizeIPA } from './neural-audio-core.js';
let runtime, pack, mode, model, dict, vocab, busy=false;
const status=text=>self.postMessage({type:'status',text});
async function configureRuntime(verified){
 runtime=await import('/ai-studio/model-runtime/transformers.min.js');
 const env=runtime.env;
 env.allowRemoteModels=false;env.allowLocalModels=true;env.useBrowserCache=false;env.useFSCache=false;env.useCustomCache=true;
 env.localModelPath='/ai-studio/verified-audio-models/';
 const prefix=env.localModelPath+verified.meta.model+'/';
 env.customCache={
  async match(key){
   const path=String(key);let relative;
   if(path.startsWith(prefix))relative=path.slice(prefix.length);
   else if(path===verified.meta.model||path.startsWith(verified.meta.model+'/'))relative=path.slice(verified.meta.model.length+1);
   else return undefined;
   const blob=verified.files.get(relative);
   return blob?new Response(blob,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(blob.size)}}):new Response(null,{status:404});
  },
  async put(){throw Error('Unverified model cache writes disabled.');}
 };
 env.backends.onnx.wasm.wasmPaths='/ai-studio/model-runtime/';
 env.backends.onnx.wasm.numThreads=1;
 env.backends.onnx.wasm.proxy=false;
}
async function load(key,file){
 if(mode)throw Error('Reset the previous model before loading another.');
 pack=await readVerifiedPack(file,key,status);mode=key;
 await configureRuntime(pack);
 status('All model files verified. Initializing local neural inference…');
 const opts={device:'wasm',dtype:'q8',local_files_only:true,revision:pack.meta.revision};
 if(mode==='kokoro'){
  dict=readCMU(await pack.files.get('lexicon/cmudict.dict').text());
  if(dict.size<100000)throw Error('Approved English dictionary could not be read.');
  vocab=JSON.parse(await pack.files.get('tokenizer.json').text()).model.vocab;
  model=await runtime.StyleTextToSpeech2Model.from_pretrained(pack.meta.model,opts);
 }else if(mode==='whisper'){
  model=await runtime.pipeline('automatic-speech-recognition',pack.meta.model,opts);
 }else throw Error('Unsupported model.');
 self.postMessage({type:'ready',mode});
}
async function tts({text,manual,voice,speed}){
 if(mode!=='kokoro'||!model)throw Error('Load the verified Kokoro pack first.');
 if(!['am_michael','af_heart'].includes(voice)||!Number.isFinite(speed)||speed<.75||speed>1.25)throw Error('Choose an approved generic voice and speed 0.75–1.25.');
 const ipa=manual?String(text):englishToIPA(text,dict);
 const ids=tokenizeIPA(ipa,vocab);
 const buf=await pack.files.get('voices/'+voice+'.bin').arrayBuffer();
 const data=new DataView(buf), index=256*Math.min(ids.length-2,509), style=Float32Array.from({length:256},(_,i)=>data.getFloat32(4*(index+i),true));
 status('Kokoro is synthesizing on this device…');
 const inputIds=new runtime.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length]);
 const out=await model({input_ids:inputIds,style:new runtime.Tensor('float32',style,[1,256]),speed:new runtime.Tensor('float32',[speed],[1])});
 const samples=Float32Array.from(out.waveform.data);
 if(!samples.length||samples.length>24000*60||samples.some(x=>!Number.isFinite(x))||!samples.some(x=>Math.abs(x)>0.003))throw Error('No usable audio was produced; do not publish this output.');
 self.postMessage({type:'tts',samples,rate:24000,ipa},[samples.buffer]);
}
async function asr({samples}){
 if(mode!=='whisper'||!model)throw Error('Load the verified Whisper pack first.');
 if(!(samples instanceof Float32Array)||samples.length<1600||samples.length>16000*60||samples.some(x=>!Number.isFinite(x))||!samples.some(x=>Math.abs(x)>.0001))throw Error('Supply non-silent mono audio, 0.1–60 seconds at 16 kHz.');
 status('Whisper is transcribing locally…');
 const result=await model(samples,{return_timestamps:true,chunk_length_s:20,stride_length_s:3});
 if(typeof result.text!=='string'||!result.text.trim())throw Error('No speech recognized.');
 self.postMessage({type:'asr',text:result.text,chunks:Array.isArray(result.chunks)?result.chunks.map(x=>({text:x.text,timestamp:x.timestamp})):[],duration:samples.length/16000});
}
self.onmessage=async({data})=>{
 if(busy){self.postMessage({type:'error',text:'One operation at a time.'});return;}
 busy=true;
 try {if(data.type==='load')await load(data.mode,data.file);else if(data.type==='tts')await tts(data);else if(data.type==='asr')await asr(data);else throw Error('Unsupported operation.');}
 catch(e){self.postMessage({type:'error',text:String(e?.message||e).slice(0,900)});}
 finally {busy=false;}
};
