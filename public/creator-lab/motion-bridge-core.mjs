// Private local shot preparation; never invokes inference or external tools.
export const MODEL='Wan-AI/Wan2.2-TI2V-5B';
export const MAX_SHOTS=6,MAX_IMAGE_BYTES=8*1024*1024,MAX_PIXELS=8*1024*1024;
const dimensions={'16:9':'1280*704','9:16':'704*1280'};
const types={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
const safe=(value,max)=>typeof value==='string'&&value.trim()&&value.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value);
export function referenceMetadata({type,bytes,width,height,sha256}){
 if(!Object.hasOwn(types,type)||!Number.isInteger(bytes)||bytes<8||bytes>MAX_IMAGE_BYTES||![width,height].every(n=>Number.isInteger(n)&&n>0&&n<=8192)||width*height>MAX_PIXELS||!(/^[0-9a-f]{64}$/).test(sha256))throw Error('Unsupported reference image.');
 return {name:'wan-reference.'+types[type],mime:type,bytes,width,height,sha256};
}
export function promptList(value){
 if(typeof value!=='string'||value.length>12000)throw Error('Enter up to six shot prompts.');
 const rows=value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(rows.length<1||rows.length>MAX_SHOTS||rows.some(p=>!safe(p,1600)))throw Error('Use one to six lines, one shot prompt per line (up to 1,600 characters each).');
 return rows;
}
export function makeMotionManifest({title,aspect,prompts,seed=2026,reference=null,rightsConfirmed=false}){
 if(!safe(title,120)||!Object.hasOwn(dimensions,aspect)||!Number.isInteger(seed)||seed<0||seed>2147483640)throw Error('Enter a valid project title, aspect and seed.');
 if(rightsConfirmed!==true)throw Error('Confirm that the supplied prompts and any reference image are authorized for your intended output.');
 const list=promptList(prompts);
 let ref=null;
 if(reference){
  ref=referenceMetadata({type:reference.mime,bytes:reference.bytes,width:reference.width,height:reference.height,sha256:reference.sha256});
  if(ref.name!==reference.name)throw Error('Invalid reference filename.');
  if((aspect==='16:9'&&ref.width<=ref.height)||(aspect==='9:16'&&ref.height<=ref.width))throw Error('Reference image must match the selected landscape or portrait orientation.');
 }
 return {schema:'lityfied-wan-motion/v1',title:title.trim(),model:MODEL,task:'ti2v-5B',size:dimensions[aspect],aspect,fps:24,frames:121,plannedSeconds:121/24,reference:ref,rightsConfirmed:true,hostedGeneration:false,shots:list.map((prompt,i)=>({id:'shot-'+String(i+1).padStart(2,'0'),prompt,seed:seed+i,output:'shot-'+String(i+1).padStart(2,'0')+'.mp4'}))};
}
