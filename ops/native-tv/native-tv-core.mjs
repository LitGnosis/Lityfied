// Private preparation gate only. No media upload, public catalog mutations, or rights grants.
import {createHash} from 'node:crypto';
const titleId=/^[a-z0-9][a-z0-9-]{1,63}$/;
const digest=/^[a-f0-9]{64}$/;
const safePath=/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?[a-zA-Z0-9_.-]*$/;
const date=/^\d{4}-\d{2}-\d{2}$/;
const rights=['script','footage','audio','music','artwork','captions','voiceAndLikeness','nativeDeviceTest'];
const fail=m=>{throw new Error('Native TV gate: '+m)};
const ok=(x,m)=>{if(!x)fail(m)};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,ks)=>object(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const text=(x,max)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=max&&!/[\x00-\x1f\x7f]/.test(x);
const validDate=x=>typeof x==='string'&&date.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export const sha256=buf=>createHash('sha256').update(buf).digest('hex');
export function relativeFile(x,ext){
 ok(typeof x==='string'&&x.length<180&&safePath.test(x)&&!x.split('/').some(s=>!s||s==='.'||s==='..'||s.includes('..'))&&x.endsWith(ext),'invalid relative package path');
 return x;
}
export function nativeURL(id,relative){
 ok(typeof id==='string'&&titleId.test(id),'invalid title ID');
 relativeFile(relative,relative.endsWith('.m3u8')?'.m3u8':relative.endsWith('.srt')?'.srt':'.ts');
 return 'https://lityfied.com/universe/hls/native-private/'+id+'/'+relative;
}
export function validateRecord(r,now=new Date()){
 const today=now.toISOString().slice(0,10);
 ok(keys(r,['id','title','sourceSha256','packageSha256','durationSeconds','language','rights','approval','captionPath']),'unexpected or missing title metadata');
 ok(typeof r.id==='string'&&titleId.test(r.id)&&text(r.title,100)&&typeof r.sourceSha256==='string'&&digest.test(r.sourceSha256)&&typeof r.packageSha256==='string'&&digest.test(r.packageSha256),'invalid ID, title or digest');
 ok(Number.isFinite(r.durationSeconds)&&r.durationSeconds>=600&&r.durationSeconds<=14400,'only 10-minute to four-hour reviewed programs');
 ok(r.language==='en','initial private device QA supports English only');
 ok(keys(r.rights,rights)&&rights.every(k=>r.rights[k]===true),'all title-specific clearances are required');
 ok(keys(r.approval,['scope','decisionRef','reviewedDate','expiresDate','territory','audience'])&&r.approval.scope==='private-device-test-only'&&text(r.approval.decisionRef,160)&&validDate(r.approval.reviewedDate)&&validDate(r.approval.expiresDate)&&r.approval.reviewedDate<=today&&r.approval.expiresDate>=today&&r.approval.reviewedDate<=r.approval.expiresDate&&Date.parse(r.approval.expiresDate)-Date.parse(r.approval.reviewedDate)<=30*86400000&&Date.parse(r.approval.expiresDate)<Date.UTC(2037,0,1)&&r.approval.territory==='US'&&r.approval.audience==='adult','current private title-specific US adult review required');
 ok(r.captionPath==='captions-en.srt','approved companion English SRT required');
 return r;
}
function lines(s){ok(typeof s==='string'&&s.length<=262144&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s),'bad playlist bytes');const a=s.trim().split(/\r?\n/).filter(x=>x.length>0);ok(a[0]==='#EXTM3U'&&a.every(x=>x.trim()===x&&x.length>0&&x.length<4000),'bad playlist header or lines');return a}
export function parseMaster(s){
 const a=lines(s),variants=[];
 for(let i=1;i<a.length;i++){
  const line=a[i];
  if(/^#EXT-X-VERSION:[1-9]$/.test(line))continue;
  if(line==='#EXT-X-INDEPENDENT-SEGMENTS')continue;
  ok(line.startsWith('#EXT-X-STREAM-INF:'),'unsupported master tag');
  const attrs=line.slice(18);
  ok(!/(?:URI=|KEYFORMAT|https?:|[\\])/i.test(attrs),'unsafe stream attributes');
  const bandwidth=Number(attrs.match(/(?:^|,)BANDWIDTH=([0-9]+)(?:,|$)/)?.[1]);
  const resolution=attrs.match(/(?:^|,)RESOLUTION=(\d+)x(\d+)(?:,|$)/);
  ok(Number.isSafeInteger(bandwidth)&&bandwidth>0&&bandwidth<=15000000&&resolution,'invalid rendition metadata');
  const width=Number(resolution[1]),height=Number(resolution[2]);
  ok(width>=256&&width<=1920&&height>=144&&height<=1080&&width%2===0&&height%2===0&&width>height,'landscape even-pixel SD/HD ladder required');
  ok(i+1<a.length,'missing rendition');const path=relativeFile(a[++i],'.m3u8');
  variants.push({path,bandwidth,width,height});
 }
 ok(variants.length>=2&&variants.length<=6&&new Set(variants.map(v=>v.path)).size===variants.length&&new Set(variants.map(v=>v.width+'x'+v.height)).size===variants.length&&new Set(variants.map(v=>v.bandwidth)).size===variants.length&&variants.some(v=>v.width>=1280&&v.height>=720),'distinct adaptive ladder with HD required');
 const sorted=[...variants].sort((a,b)=>a.height-b.height);
 ok(sorted.every((v,i)=>i===0||v.height>sorted[i-1].height&&v.bandwidth>sorted[i-1].bandwidth),'nonmonotonic ladder');
 return variants;
}
export function parseMedia(s){
 const a=lines(s),segments=[];let version=false,vod=false,target=0,end=false,seq=false,independent=false;
 for(let i=1;i<a.length;i++){
  let line=a[i];if(/^#EXT-X-VERSION:[1-9]$/.test(line)){version=true;continue}
  if(line==='#EXT-X-PLAYLIST-TYPE:VOD'){vod=true;continue}
  if(line==='#EXT-X-INDEPENDENT-SEGMENTS'){independent=true;continue;}
  if(line==='#EXT-X-MEDIA-SEQUENCE:0'){seq=true;continue}
  if(/^#EXT-X-TARGETDURATION:[1-9][0-9]?$/.test(line)){target=Number(line.split(':')[1]);continue}
  if(line==='#EXT-X-ENDLIST'&&i===a.length-1){end=true;continue}
  const duration=Number(line.match(/^#EXTINF:([0-9]+(?:\.[0-9]+)?),$/)?.[1]);
  ok(Number.isFinite(duration)&&duration>0&&duration<=10&&i+1<a.length,'unsupported media tag or duration');
  const path=relativeFile(a[++i],'.ts');ok(!path.includes('/'),'segment must be in its rendition directory');segments.push({path,duration});
 }
 ok(version&&vod&&seq&&independent&&target>=1&&target<=10&&end&&segments.length>1&&segments.length<=14400&&new Set(segments.map(x=>x.path)).size===segments.length&&segments.every(x=>Math.round(x.duration)<=target),'invalid complete MPEG-TS VOD');
 return {segments,duration:segments.reduce((a,b)=>a+b.duration,0)};
}
export function validateProbe(p,expected){
 ok(object(p)&&Array.isArray(p.streams)&&object(p.format),'missing media inspection');
 const v=p.streams.filter(s=>s.codec_type==='video'),a=p.streams.filter(s=>s.codec_type==='audio');
 ok(v.length===1&&a.length===1&&p.streams.length===2&&v[0].codec_name==='h264'&&v[0].pix_fmt==='yuv420p'&&a[0].codec_name==='aac'&&a[0].channels===2&&[44100,48000].includes(Number(a[0].sample_rate)),'H.264 yuv420p and stereo AAC required');
 const d=Number(p.format.duration);ok(Number.isFinite(d)&&Math.abs(d-expected.duration)<=2,'runtime mismatch');
 if(expected.width)ok(v[0].width===expected.width&&v[0].height===expected.height,'rendition dimensions mismatch');
 else ok(v[0].width>=1280&&v[0].height>=720&&v[0].width>v[0].height,'HD landscape master required');
 return d;
}
export function validateCaptions(s,duration){
 ok(typeof s==='string'&&s.length>0&&s.length<=2000000&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s),'invalid captions');
 let last=-1,count=0;
 const time=t=>{const q=t.match(/^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/);return q?Number(q[1])*3600+Number(q[2])*60+Number(q[3])+Number(q[4])/1000:NaN};
 for(const part of s.trim().split(/\r?\n\s*\r?\n/)){
  const a=part.split(/\r?\n/),m=a[1]?.match(/^(\d\d:\d\d:\d\d,\d{3}) --> (\d\d:\d\d:\d\d,\d{3})$/),start=time(m?.[1]||''),end=time(m?.[2]||'');
  ok(/^[1-9]\d*$/.test(a[0])&&Number(a[0])===count+1&&start>=last&&end>start&&end<=duration+.25&&a.slice(2).join('').trim().length>0,'invalid cue ordering, timing or text');
  count++;last=start;
 }
 ok(count>0,'captions required');return count;
}
// Digest covers every exact playlist, segment, caption path and hash. Sorting here makes ledgers reproducible.
export function packageDigest(entries){
 ok(Array.isArray(entries)&&entries.length>2&&new Set(entries.map(e=>e.path)).size===entries.length&&entries.every(e=>text(e.path,180)&&digest.test(e.sha256)&&Number.isSafeInteger(e.bytes)&&e.bytes>0),'invalid package file ledger');
 return sha256(JSON.stringify([...entries].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0).map(e=>[e.path,e.bytes,e.sha256])));
}
export function nativeCandidate(r,verified,now=new Date()){
 validateRecord(r,now);
 ok(verified?.packageSha256===r.packageSha256&&verified.sourceSha256===r.sourceSha256&&verified.durationSeconds===r.durationSeconds&&verified.liveVerified===true&&verified.allExactFiles===true,'verified exact local package and live sample delivery required');
 return {id:r.id,title:r.title,url:nativeURL(r.id,'master.m3u8'),subtitleUrl:nativeURL(r.id,r.captionPath),duration:r.durationSeconds,streamFormat:'hls',scope:'private-device-test-only',validUntilEpochSeconds:(Date.parse(r.approval.expiresDate)+86400000)/1000};
}
