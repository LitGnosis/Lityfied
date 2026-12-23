// Local metadata parser only: no inflation, no execution, no network.
const MiB=1048576;
export function inspectZip(buffer){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<22||buffer.byteLength>20*MiB)throw Error('ZIP must be between 22 bytes and 20 MiB.');
 const v=new DataView(buffer), u=new Uint8Array(buffer),sig=(i,x)=>i>=0&&i+4<=u.length&&v.getUint32(i,true)===x;
 let end=-1;for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(sig(i,0x06054b50)&&i+22+v.getUint16(i+20,true)===u.length){end=i;break;}
 if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))throw Error('Missing ZIP end directory or multi-disk ZIP.');
 const total=v.getUint16(end+10,true),same=v.getUint16(end+8,true),length=v.getUint32(end+12,true),start=v.getUint32(end+16,true);
 if(!total||total!==same||total>400||start+length!==end)throw Error('ZIP directory is invalid, too large, or uses unsupported ZIP64.');
 let pos=start,uncompressed=0,hasIndex=false;const names=new Set(),ranges=[],dec=new TextDecoder('utf-8',{fatal:true});
 for(let i=0;i<total;i++){
  if(pos+46>end||!sig(pos,0x02014b50))throw Error('Invalid ZIP entry directory.');
  const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),c=v.getUint32(pos+20,true),s=v.getUint32(pos+24,true),nl=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),disk=v.getUint16(pos+34,true),attrs=v.getUint32(pos+38,true),local=v.getUint32(pos+42,true);
  if(!nl||nl>256||pos+46+nl+extra+comment>end||disk||flags&1||![0,8].includes(method)||((attrs>>>16)&0xf000)===0xa000||c>20*MiB||s>30*MiB||s>0&&c===0||c>0&&s/c>200||local>=start||!sig(local,0x04034b50))throw Error('Unsupported, encrypted, oversized, or unsafe ZIP entry.');
  const name=dec.decode(u.subarray(pos+46,pos+46+nl));const parts=name.replace(/\/$/,'').split('/');
  if(!name||name.startsWith('/')||name.includes('\\')||name.includes(':')||/[\x00-\x1f\x7f]/.test(name)||parts.some(p=>!p||p==='.'||p==='..')||names.has(name.toLowerCase()))throw Error('Unsafe or duplicate file path in ZIP.');
  if(local+30>start)throw Error('Truncated local entry header.');
  const ln=v.getUint16(local+26,true), le=v.getUint16(local+28,true), loadStart=local+30+ln+le;
  if(loadStart+c>start||ln!==nl||v.getUint16(local+8,true)!==method||v.getUint16(local+6,true)&1||dec.decode(u.subarray(local+30,local+30+ln))!==name)throw Error('Local and central ZIP metadata do not match.');
  if(ranges.some(([a,b])=>local<b&&loadStart+c>a))throw Error('Overlapping ZIP entry ranges.');ranges.push([local,loadStart+c]);
  names.add(name.toLowerCase());
  if(!name.endsWith('/')&&!/\.(html|htm|js|mjs|css|json|txt|md|png|jpg|jpeg|webp|svg|gif|ico|mp3|wav|ogg|mp4|webm|woff2?|ttf|otf|wasm|atlas|bin)$/i.test(name))throw Error('Unexpected file extension. Supply HTML5 source and standard assets only.');
  if(name==='index.html'&&s>0)hasIndex=true;
  uncompressed+=s;if(uncompressed>100*MiB)throw Error('Expanded ZIP metadata exceeds 100 MiB.');
  pos+=46+nl+extra+comment;
 }
 if(pos!==end||!hasIndex)throw Error('Missing root index.html or invalid central directory.');
 return Object.freeze({entries:total,compressedBytes:u.length,declaredExpandedBytes:uncompressed,rootIndex:true,inspection:'directory-metadata-only'});
}
