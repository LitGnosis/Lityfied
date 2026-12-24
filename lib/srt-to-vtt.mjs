/** Pure local caption conversion. Strict SRT input, bounded UTF-8 bytes,
 * no external fetching or timing invention; original cue text is escaped. */
export const MAX_SRT_BYTES=256*1024,MAX_CUES=2000;
const validTime=/^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/;
const escapeText=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const ms=t=>{const m=validTime.exec(t);if(!m)throw Error('Invalid SRT timestamp');return Number(m[1])*3600000+Number(m[2])*60000+Number(m[3])*1000+Number(m[4]);};
export function srtToVtt(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_SRT_BYTES||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text))throw Error('Invalid or oversized SRT');
 const normalized=text.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim();
 if(!normalized)throw Error('No SRT cues');
 const blocks=normalized.split(/\n[ \t]*\n+/);if(blocks.length>MAX_CUES)throw Error('Too many SRT cues');
 let prior=-1;const output=[];
 for(let i=0;i<blocks.length;i++){
  const lines=blocks[i].split('\n'),index=lines.shift(),stamp=lines.shift();
  if(index!==String(i+1)||typeof stamp!=='string'||!lines.length||lines.length>8||lines.some(s=>!s.trim()||s.length>1000||s.includes('-->')))throw Error('Malformed SRT cue '+(i+1));
  const m=/^(\d{2}:[0-5]\d:[0-5]\d,\d{3})[ \t]+-->[ \t]+(\d{2}:[0-5]\d:[0-5]\d,\d{3})$/.exec(stamp);
  if(!m)throw Error('Malformed SRT cue timing '+(i+1));
  const start=ms(m[1]),end=ms(m[2]);if(start>=end||start<prior)throw Error('Invalid or unordered SRT cue range '+(i+1));prior=start;
  output.push(String(i+1)+'\n'+m[1].replace(',','.')+' --> '+m[2].replace(',','.')+'\n'+lines.map(escapeText).join('\n'));
 }
 return 'WEBVTT\n\n'+output.join('\n\n')+'\n';
}
