// The hashes below were computed from TLS-verified official pinned blobs.
// ONNX weight SHA-256 values independently matched their published Hugging Face hashes.
// All models Apache-2.0; no license grant for generated content or underlying datasets implied.
const file=(path,bytes,sha256)=>Object.freeze({path,bytes,sha256});
export const models=Object.freeze({
 writing:Object.freeze({
  name:'Local AI writing',id:'Xenova/flan-t5-small',revision:'624f447d2e4e10577e67289135979432d103bbf1',
  license:'Apache-2.0',task:'text2text-generation',dtype:'q8',
  help:'Compact English-writing model. Generates new text, but may repeat prompts, omit context, or invent details. Review and fact-check every draft.',
  files:Object.freeze([
   file('config.json',1532,'a405fa336368f00e595e3a3f8f445e0318996f6d277008df11a577425a58e28d'),
   file('tokenizer.json',2422164,'d7af4599a1914d04aaf44839418757f40ccca4c78033edeba369484978378335'),
   file('tokenizer_config.json',2349,'8463612fde6595bf924e405f08192e1c58887e71332db2b9b287052dd3e180e1'),
   file('generation_config.json',147,'6a6163360ca1826ba86f43d38af8d46d960b14a43090b619a5604e0b0bbf896c'),
   file('special_tokens_map.json',2201,'5c87151ef0f72a99d1f766a4c418bd2a1f90aaa30a8e22fe5eca9641daebb64f'),
   file('onnx/encoder_model_quantized.onnx',35759127,'968ce399b8dcdfd4c36833db51e9f78f327f7272ee9e2777fc2b3c8693208e90'),
   file('onnx/decoder_model_merged_quantized.onnx',59339331,'73e2e942503221d7844715a8d824f68d8a2e878483f1c923849c177f0c441df1')
  ])
 }),
 search:Object.freeze({
  name:'Semantic note search',id:'Xenova/all-MiniLM-L6-v2',revision:'cb3d680149bf9a3209564e1b27ab3bb355b65707',
  license:'Apache-2.0',task:'feature-extraction',dtype:'q8',
  help:'Matches English notes by meaning. Similarity scores are not probabilities or verified facts; long notes may be truncated by the compact model.',
  files:Object.freeze([
   file('config.json',650,'7135149f7cffa1a573466c6e4d8423ed73b62fd2332c575bf738a0d033f70df7'),
   file('tokenizer.json',711661,'da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0'),
   file('tokenizer_config.json',366,'9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3'),
   file('special_tokens_map.json',125,'b6d346be366a7d1d48332dbc9fdf3bf8960b5d879522b7799ddba59e76237ee3'),
   file('onnx/model_quantized.onnx',22972370,'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1')
  ])
 })
});
export function modelURL(model, file) { return 'https://huggingface.co/'+model.id+'/resolve/'+model.revision+'/'+file.path; }
export function modelSize(model){return model.files.reduce((sum,f)=>sum+f.bytes,0);}
export function validateNotes(raw,query) {
 const notes=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if (!query.trim()||query.length>400) throw new Error('Enter a search query of 1–400 characters.');
 if (!notes.length||notes.length>24||notes.some(x=>x.length>500)) throw new Error('Enter 1–24 notes, one per line, each up to 500 characters.');
 return notes;
}
