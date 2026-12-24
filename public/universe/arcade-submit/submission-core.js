// Local-only static package preflight. Never executes, mounts, uploads, or publishes a game.
const MiB=1048576;
export const ZIP_LIMITS=Object.freeze({archive:20*MiB,entry:30*MiB,expanded:100*MiB,entries:400,ratio:200});
const MIME=Object.freeze({html:'text/html',htm:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',txt:'text/plain',md:'text/plain',atlas:'text/plain',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',ico:'image/x-icon',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',mp4:'video/mp4',webm:'video/webm',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',otf:'font/otf',wasm:'application/wasm',pck:'application/octet-stream',data:'application/octet-stream',bin:'application/octet-stream',glb:'model/gltf-binary'});
const decoder=new TextDecoder('utf-8',{fatal:true});
function fail(message){throw Error(message);}
const ascii=(u,at,n)=>String.fromCharCode(...u.subarray(at,at+n));
const signature=(u,at,bytes)=>bytes.every((b,i)=>u[at+i]===b);
function extraFields(v,from,len){const end=from+len;for(let p=from;p<end;){if(p+4>end)fail('Malformed ZIP extra field.');const tag=v.getUint16(p,true),size=v.getUint16(p+2,true);p+=4;if(p+size>end)fail('Malformed ZIP extra field.');if(![0x5455,0x7875,0x000a].includes(tag))fail('Unsupported ZIP extra field (ZIP64, Unicode aliases or encryption).');p+=size;}}
function safePath(name){const path=name.endsWith('/')?name.slice(0,-1):name;const parts=path.split('/');if(!path||path.length>240||parts.length>16||parts.some(p=>!p||p==='.'||p==='..'||p.length>100||!(/^[A-Za-z0-9_. -]+$/).test(p)||/[. ]$/.test(p)||/^\s/.test(p)||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)))fail('Unsafe, non-portable or ambiguous ZIP path.');return path;}
function readDirectory(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<22||buffer.byteLength>ZIP_LIMITS.archive)fail('ZIP must be between 22 bytes and 20 MiB.');
 const v=new DataView(buffer),u=new Uint8Array(buffer),sig=(i,x)=>i>=0&&i+4<=u.length&&v.getUint32(i,true)===x;
 let end=-1;for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(sig(i,0x06054b50)&&i+22+v.getUint16(i+20,true)===u.length){end=i;break;}
 if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))fail('Missing ZIP end directory or multi-disk ZIP.');
 const total=v.getUint16(end+10,true),same=v.getUint16(end+8,true),length=v.getUint32(end+12,true),start=v.getUint32(end+16,true);
 if(!total||total!==same||total>ZIP_LIMITS.entries||start+length!==end||start<30)fail('ZIP directory is invalid, too large, or uses unsupported ZIP64.');
 let pos=start,uncompressed=0,hasIndex=false;const names=new Map(),pathCase=new Map(),ranges=[],entries=[];
 for(let i=0;i<total;i++){
  if(pos+46>end||!sig(pos,0x02014b50))fail('Invalid ZIP entry directory.');
  const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),crc=v.getUint32(pos+16,true),c=v.getUint32(pos+20,true),s=v.getUint32(pos+24,true),nl=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),disk=v.getUint16(pos+34,true),attrs=v.getUint32(pos+38,true),local=v.getUint32(pos+42,true),kind=(attrs>>>16)&0xf000;
  if(!nl||nl>256||pos+46+nl+extra+comment>end||disk||flags&~0x080e||![0,8].includes(method)||method===0&&((flags&6)||c!==s)||![0,0x8000,0x4000].includes(kind)||c>ZIP_LIMITS.archive||s>ZIP_LIMITS.entry||s>0&&c===0||c>0&&s/c>ZIP_LIMITS.ratio||local>=start||!sig(local,0x04034b50))fail('Unsupported, encrypted, oversized, or unsafe ZIP entry.');
  const name=decoder.decode(u.subarray(pos+46,pos+46+nl)),path=safePath(name),key=path.toLowerCase(),dir=name.endsWith('/');
  const pathParts=path.split('/');for(let j=1;j<=pathParts.length;j++){const prefix=pathParts.slice(0,j).join('/'),fold=prefix.toLowerCase();if(pathCase.has(fold)&&pathCase.get(fold)!==prefix)fail('Inconsistent letter case in ZIP paths.');pathCase.set(fold,prefix);}
  if(names.has(key)||kind===0x4000&&!dir||kind===0x8000&&dir||dir&&s!==0)fail('Unsafe or duplicate file path in ZIP.');names.set(key,dir);
  extraFields(v,pos+46+nl,extra);
  if(local+30>start)fail('Truncated local entry header.');
  const ln=v.getUint16(local+26,true),le=v.getUint16(local+28,true),loadStart=local+30+ln+le;
  if(loadStart+c>start||ln!==nl||v.getUint16(local+8,true)!==method||v.getUint16(local+6,true)!==flags||decoder.decode(u.subarray(local+30,local+30+ln))!==name)fail('Local and central ZIP metadata do not match.');extraFields(v,local+30+ln,le);
  const lc=v.getUint32(local+18,true),ls=v.getUint32(local+22,true),lcrc=v.getUint32(local+14,true);let after=loadStart+c;
  if(flags&8){if((lcrc!==0&&lcrc!==crc)||(lc!==0&&lc!==c)||(ls!==0&&ls!==s))fail('Local and central ZIP metadata do not match.');if(sig(after,0x08074b50))after+=4;if(after+12>start||v.getUint32(after,true)!==crc||v.getUint32(after+4,true)!==c||v.getUint32(after+8,true)!==s)fail('ZIP data descriptor does not match directory.');after+=12;}
  else if(lcrc!==crc||lc!==c||ls!==s)fail('Local and central ZIP metadata do not match.');
  if(ranges.some(([a,b])=>local<b&&after>a))fail('Overlapping ZIP entry ranges.');ranges.push([local,after]);
  const ext=dir?'':path.split('.').pop().toLowerCase();if(!dir&&(!path.includes('.')||!Object.hasOwn(MIME,ext)))fail('Unexpected or unsupported file extension. Supply static HTML5 source and supported assets only. SVG, native executables, archives and server scripts are not accepted.');
  if(!dir&&textTypes.has(ext)&&s>8*MiB)fail('Text asset exceeds 8 MiB: '+path);if(name==='index.html'&&s>0)hasIndex=true;
  uncompressed+=s;if(uncompressed>ZIP_LIMITS.expanded)fail('Expanded ZIP metadata exceeds 100 MiB.');entries.push({path,name,dir,ext,method,crc,compressed:c,expanded:s,loadStart});
  pos+=46+nl+extra+comment;
 }
 for(const [path] of names){const parts=path.split('/');for(let i=1;i<parts.length;i++)if(names.get(parts.slice(0,i).join('/'))===false)fail('ZIP file and directory paths conflict.');}
 ranges.sort((a,b)=>a[0]-b[0]);let expected=0;for(const [a,b] of ranges){if(a!==expected)fail('Unexpected data outside ZIP entries.');expected=b;}if(expected!==start)fail('Unexpected data before ZIP directory.');
 if(pos!==end||!hasIndex)fail('Missing root index.html or invalid central directory.');return {entries,compressedBytes:u.length,declaredExpandedBytes:uncompressed,rootIndex:true};
}
export function inspectZip(buffer){const z=readDirectory(buffer);return Object.freeze({entries:z.entries.length,compressedBytes:z.compressedBytes,declaredExpandedBytes:z.declaredExpandedBytes,rootIndex:true,inspection:'directory-metadata-only'});}
const crcTable=new Uint32Array(256);for(let i=0;i<256;i++){let n=i;for(let j=0;j<8;j++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;crcTable[i]=n>>>0;}
function crc32(bytes){let crc=0xffffffff;for(let i=0;i<bytes.length;i++)crc=crcTable[(crc^bytes[i])&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
async function entryBytes(buffer,e,signal){if(signal?.aborted)fail('ZIP inspection canceled.');const input=new Uint8Array(buffer,e.loadStart,e.compressed);if(e.method===0)return input;if(typeof DecompressionStream!=='function')fail('This browser cannot safely inflate this ZIP. Re-export with Store compression or use a modern browser.');let stream;try{stream=new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw'));}catch{fail('This browser cannot safely inflate raw ZIP entries. Re-export with Store compression.');}const output=new Uint8Array(e.expanded),r=stream.getReader();let offset=0;try{while(true){const {value,done}=await r.read();if(done)break;if(signal?.aborted){await r.cancel();fail('ZIP inspection canceled.');}if(offset+value.length>output.length){await r.cancel();fail('ZIP expands beyond declared entry size.');}output.set(value,offset);offset+=value.length;}}finally{r.releaseLock();}if(offset!==output.length)fail('Expanded ZIP entry size does not match directory.');return output;}
const textTypes=new Set(['html','htm','js','mjs','css','json','txt','md','atlas']);
function magic(bytes,e){const ext=e.ext,u=bytes,n=u.length,at=(p,s)=>ascii(u,p,s.length)===s;let format=ext,externalReferences=false,networkCode=false;
 if(textTypes.has(ext)){
  if(n>8*MiB)fail('Text asset exceeds 8 MiB: '+e.path);const t=decoder.decode(u);if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(t))fail('Binary or malformed text asset: '+e.path);if(ext==='html'||ext==='htm'){let prefix=t.slice(0,4096).trimStart();while(prefix.startsWith('<!--')){const i=prefix.indexOf('-->');if(i<0)break;prefix=prefix.slice(i+3).trimStart();}if(!/^(?:<!doctype\s+html\b|<html\b|<head\b|<body\b|<meta\b|<title\b|<canvas\b|<script\b)/i.test(prefix))fail('HTML document signature missing: '+e.path);}
  if(ext==='json'){if(n>4*MiB)fail('JSON asset too large for safe validation: '+e.path);try{JSON.parse(t);}catch{fail('Malformed JSON: '+e.path);}}
  externalReferences=/https?:\/\/|(?:src|href)\s*=\s*["']\/\//i.test(t);networkCode=/\b(?:fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|serviceWorker|navigator\.serviceWorker|document\.cookie|localStorage|indexedDB)/i.test(t);
 }else{
  const ok=ext==='png'?signature(u,0,[137,80,78,71,13,10,26,10])&&n>=33&&at(12,'IHDR'):ext==='jpg'||ext==='jpeg'?n>=4&&signature(u,0,[255,216,255])&&signature(u,n-2,[255,217]):ext==='webp'?n>=20&&at(0,'RIFF')&&at(8,'WEBP'):ext==='gif'?n>=14&&(at(0,'GIF87a')||at(0,'GIF89a')):ext==='ico'?n>=6&&signature(u,0,[0,0,1,0]):ext==='mp3'?n>=3&&(at(0,'ID3')||u[0]===255&&(u[1]&0xe0)===0xe0):ext==='wav'?n>=12&&at(0,'RIFF')&&at(8,'WAVE'):ext==='ogg'?at(0,'OggS'):ext==='mp4'?n>=12&&at(4,'ftyp'):ext==='webm'?signature(u,0,[0x1a,0x45,0xdf,0xa3]):ext==='woff'?at(0,'wOFF'):ext==='woff2'?at(0,'wOF2'):ext==='ttf'?n>=12&&(signature(u,0,[0,1,0,0])||at(0,'true')):ext==='otf'?at(0,'OTTO'):ext==='wasm'?signature(u,0,[0,97,115,109,1,0,0,0]):ext==='pck'?at(0,'GDPC'):ext==='glb'?n>=12&&at(0,'glTF'):ext==='data'||ext==='bin'?at(0,'UnityWebData1.0')||at(0,'UnityFS')||at(0,'GDPC')||at(0,'glTF'):false;
  if(!ok)fail('Asset signature does not match allowed format: '+e.path);if(ext==='data'||ext==='bin')format=at(0,'GDPC')?'godot-pck':at(0,'glTF')?'glb':'unity-data';
 }
 return {format,mime:MIME[ext],externalReferences,networkCode};
}
export async function validateZip(buffer,{signal}={}){const z=readDirectory(buffer),files=[],flags={externalReferenceFiles:0,networkOrStorageCodeFiles:0};let verified=0;
 for(const e of z.entries){const bytes=await entryBytes(buffer,e,signal);if(bytes.length!==e.expanded||crc32(bytes)!==e.crc)fail('ZIP entry CRC/size verification failed: '+e.path);verified+=bytes.length;if(verified>ZIP_LIMITS.expanded)fail('Expanded ZIP exceeds 100 MiB.');if(e.dir)continue;const result=magic(bytes,e);if(result.externalReferences)flags.externalReferenceFiles++;if(result.networkCode)flags.networkOrStorageCodeFiles++;files.push(Object.freeze({path:e.path,bytes:e.expanded,crc32:e.crc.toString(16).padStart(8,'0'),mime:result.mime,format:result.format,externalReferenceHint:result.externalReferences,networkOrStorageHint:result.networkCode}));}
 if(verified!==z.declaredExpandedBytes)fail('Expanded bytes do not match directory.');return Object.freeze({entries:z.entries.length,compressedBytes:z.compressedBytes,declaredExpandedBytes:z.declaredExpandedBytes,verifiedExpandedBytes:verified,rootIndex:true,inspection:'static-integrity-and-signature-review-only',files:Object.freeze(files),flags:Object.freeze(flags),execution:false,uploaded:false,published:false});
}
