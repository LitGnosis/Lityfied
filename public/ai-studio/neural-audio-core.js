import { AUDIO_MODELS } from './neural-audio-manifest.js';
const decoder = new TextDecoder('utf-8',{fatal:true});
const MAX_PACK = 120 * 1024 * 1024, MAX_ENTRY_COUNT=32;
const SHA = b => Array.from(new Uint8Array(b), x=>x.toString(16).padStart(2,'0')).join('');
/**
 * Read an uncompressed ZIP pack directly as slices (never extract, execute or upload).
 * Only the exact sizes and SHA256 allowlisted assets can reach the model.
 * Reject encryption, data descriptors, compression, zip64, unknown binary entries,
 * invalid paths, duplicates and archive truncation. A plain LICENSE/README is ignored.
 */
export async function readVerifiedPack(pack,modelKey,onProgress=()=>{}) {
 const meta=AUDIO_MODELS[modelKey];
 if(!meta || !(pack instanceof Blob)||!pack.size||pack.size>MAX_PACK)throw Error('Choose the exact ZIP_STORED model pack, up to 120 MiB.');
 if(!globalThis.crypto?.subtle)throw Error('Secure SHA-256 verification is required.');
 const files=new Map();let offset=0,count=0,sawCentral=false;
 while(offset+4<=pack.size){
  const signature=new DataView(await pack.slice(offset,offset+4).arrayBuffer()).getUint32(0,true);
  if(signature===0x02014b50||signature===0x06054b50){sawCentral=true;break;}
  if(signature!==0x04034b50||offset+30>pack.size||++count>MAX_ENTRY_COUNT)throw Error('Invalid or unsupported ZIP archive.');
  const h=new DataView(await pack.slice(offset,offset+30).arrayBuffer());
  const flags=h.getUint16(6,true), method=h.getUint16(8,true), compressed=h.getUint32(18,true), size=h.getUint32(22,true), nameLength=h.getUint16(26,true), extra=h.getUint16(28,true);
  if((flags & ~0x800)!==0||method!==0||size!==compressed||!nameLength||nameLength>512||extra>2048||size===0xffffffff)throw Error('Use a plain uncompressed, unencrypted ZIP model pack (ZIP_STORED).');
  const dataOffset=offset+30+nameLength+extra;
  if(dataOffset+size>pack.size)throw Error('Incomplete model pack.');
  const name=decoder.decode(await pack.slice(offset+30,offset+30+nameLength).arrayBuffer());
  if(!/^[A-Za-z0-9._/-]+$/.test(name)||name.startsWith('/')||name.split('/').some(p=>p==='..'||p==='.'))throw Error('Unsafe or unexpected ZIP entry path.');
  const relative=name.startsWith(meta.model+'/')?name.slice(meta.model.length+1):name;
  if(relative.endsWith('/')&&size===0){offset=dataOffset;continue;}
  if(Object.hasOwn(meta.files,relative)){
   const expected=meta.files[relative];
   if(files.has(relative)||size!==expected.bytes)throw Error('Incorrect or duplicated file: '+relative);
   const slice=pack.slice(dataOffset,dataOffset+size);
   onProgress('Verifying '+relative+'…');
   const hash=SHA(await crypto.subtle.digest('SHA-256',await slice.arrayBuffer()));
   if(hash!==expected.sha256)throw Error('Integrity mismatch: '+relative);
   files.set(relative,slice);
  } else if(!/^(?:[^/]+\/)*(?:LICENSE(?:[-_.][A-Za-z0-9.-]+)?|README(?:[-_.][A-Za-z0-9.-]+)?|NOTICE(?:[-_.][A-Za-z0-9.-]+)?|PROVENANCE(?:[-_.][A-Za-z0-9.-]+)?)(?:\.txt|\.md)?$/i.test(relative)||size>256000){
   throw Error('Unexpected file in model pack: '+relative);
  }
  offset=dataOffset+size;
 }
 if(!sawCentral||pack.size<22)throw Error('ZIP central directory is missing.');
 const end=new DataView(await pack.slice(pack.size-22).arrayBuffer());
 if(end.getUint32(0,true)!==0x06054b50||end.getUint16(4,true)!==0||end.getUint16(6,true)!==0||end.getUint16(8,true)!==count||end.getUint16(10,true)!==count||end.getUint32(16,true)!==offset||end.getUint32(12,true)!==pack.size-22-offset||end.getUint16(20,true)!==0)throw Error('Incomplete or nonstandard ZIP central directory.');
 for(const key of Object.keys(meta.files))if(!files.has(key))throw Error('Missing approved model asset: '+key);
 return {meta,files};
}
const CMU_MAP=Object.freeze({AA:'ɑ',AE:'æ',AH:'ʌ',AO:'ɔ',AW:'aʊ',AY:'aɪ',B:'b',CH:'ʧ',D:'d',DH:'ð',EH:'ɛ',ER:'ɜɹ',EY:'eɪ',F:'f',G:'ɡ',HH:'h',IH:'ɪ',IY:'iː',JH:'ʤ',K:'k',L:'l',M:'m',N:'n',NG:'ŋ',OW:'oʊ',OY:'ɔɪ',P:'p',R:'ɹ',S:'s',SH:'ʃ',T:'t',TH:'θ',UH:'ʊ',UW:'uː',V:'v',W:'w',Y:'j',Z:'z',ZH:'ʒ'});
export function readCMU(text){
 if(typeof text!=='string')throw Error('Expected verified dictionary text.');
 const dict=new Map();
 for(const row0 of text.split(/\r?\n/)){
  const row=row0.split(' #')[0].trim();if(!row||row.startsWith('#')||row.startsWith(';;;'))continue;
  const [key,...phones]=row.split(/\s+/);if(!key||!phones.length||/\(\d+\)$/.test(key)||dict.has(key.toLowerCase()))continue;
  const converted=phones.map(p=>{
   const m=p.match(/^([A-Z]+)([012]?)$/);if(!m||!Object.hasOwn(CMU_MAP,m[1]))return null;
   const ipa=m[1]==='AH'&&m[2]==='0'?'ə':m[1]==='ER'&&m[2]==='0'?'ɚ':CMU_MAP[m[1]];
   return (m[2]==='1'?'ˈ':m[2]==='2'?'ˌ':'')+ipa;
  });
  if(converted.every(p=>p!==null))dict.set(key.toLowerCase(),converted.join(''));
 }
 return dict;
}
/** Dictionary-based English phonemes, not a multilingual grapheme-to-phoneme model.
 * Unknown words/digits are rejected, not guessed; users may enter IPA directly.
 */
export function englishToIPA(text,dict){
 if(typeof text!=='string'||!text.trim()||text.length>400)throw Error('Enter 1–400 characters of English narration.');
 const value=text.replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[-–]/g,' ').replace(/\s+/g,' ').trim();
 const chunks=value.match(/[A-Za-z]+(?:'[A-Za-z]+)*|[;:,.!?—…"()]|\s+|[^\s]/g)||[];
 const missing=new Set();
 const ipa=chunks.map(s=>{
  if(/^[A-Za-z]/.test(s)){const p=dict.get(s.toLowerCase());if(!p)missing.add(s);return p||'';}
  if(/^\s+$/.test(s))return ' ';
  if(/^[;:,.!?—…"()]$/.test(s))return s;
  missing.add(s);return '';
 }).join('').trim();
 if(missing.size)throw Error('Unknown spelling or symbol: '+[...missing].slice(0,8).join(', ')+'. Spell numbers out or use manual IPA.');
 return ipa;
}
export function tokenizeIPA(ipa,vocab) {
 if(typeof ipa!=='string'||!ipa.trim()||ipa.length>400)throw Error('Enter 1–400 Unicode phoneme characters.');
 const ids=[];
 for(const p of ipa.trim().replace(/\s+/g,' ')){
  const token=vocab[p];if(!Number.isInteger(token)||token===0)throw Error('Unsupported phoneme: '+p);
  ids.push(token);
 }
 if(!ids.length||ids.length>400)throw Error('Narration exceeds the 400-phoneme safety limit.');
 return [0,...ids,0];
}
