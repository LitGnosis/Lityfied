import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ids=Object.freeze(['forge-your-brand','gameplay-showcase','from-brief-to-deliverable']);
const kinds=Object.freeze({'forge-your-brand':'Original spec commercial','gameplay-showcase':'Actual gameplay capture','from-brief-to-deliverable':'Studio education'});
const folder='studio-licensing/creative-reel';
const output='studio-licensing/creative-reel.html';
const maxBytes=Object.freeze({video:45*1024*1024,poster:2*1024*1024,captions:64*1024});
const defaultPublic=fileURLToPath(new URL('../public/',import.meta.url));
const fail=message=>{throw new Error('Creative reel: '+message)};
const check=(value,message)=>{if(!value)fail(message)};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const info=bytes=>({bytes:bytes.length,sha256:digest(bytes)});
const plain=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&x.trim()===x&&!/[\x00-\x1f\x7f]/.test(x);
const exact=(obj,keys)=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join('|')===[...keys].sort().join('|');
function regular(file,max){
 const stat=fs.lstatSync(file);check(stat.isFile()&&stat.size>0&&stat.size<=max,path.basename(file)+' must be a nonempty regular file within the cap');return fs.readFileSync(file);
}
function asset(publicDir,id,kind){
 check(ids.includes(id),'unknown demo ID');
 const ext=kind==='video'?'mp4':kind==='poster'?'jpg':'vtt';
 return path.join(publicDir,folder,id+'.'+ext);
}
function boxes(bytes,start=0,end=bytes.length){
 const found=[];let offset=start;
 while(offset<end){
  check(end-offset>=8,'truncated MP4 box');
  let size=bytes.readUInt32BE(offset),header=8;const type=bytes.toString('latin1',offset+4,offset+8);
  if(size===1){check(end-offset>=16,'truncated MP4 large box');const n=bytes.readBigUInt64BE(offset+8);check(n<=BigInt(Number.MAX_SAFE_INTEGER),'oversized MP4 box');size=Number(n);header=16;}
  if(size===0)size=end-offset;
  check(size>=header&&offset+size<=end,'invalid MP4 box bounds');
  found.push({type,start:offset,body:offset+header,end:offset+size});offset+=size;
 }
 return found;
}
const children=(b,box)=>boxes(b,box.body,box.end);
function one(list,type){const selected=list.filter(x=>x.type===type);check(selected.length===1,'expected one MP4 '+type);return selected[0];}
function sampleType(b,trak){
 const media=children(b,one(children(b,trak),'mdia')),handler=one(media,'hdlr');
 check(handler.end-handler.body>=12,'truncated MP4 handler');
 const type=b.toString('latin1',handler.body+8,handler.body+12);
 if(!['vide','soun'].includes(type))return null;
 const stbl=children(b,one(children(b,one(media,'minf')),'stbl'));
 const stsd=one(stbl,'stsd'),stsz=one(stbl,'stsz');
 check(stsd.end-stsd.body>=8&&stsz.end-stsz.body>=12,'invalid MP4 sample tables');
 const count=b.readUInt32BE(stsd.body+4),entries=boxes(b,stsd.body+8,stsd.end);
 check(count===entries.length&&count>0&&b.readUInt32BE(stsz.body+8)>0,'empty MP4 track');
 const formats=entries.map(x=>x.type);
 if(type==='soun')return {type,formats};
 // tkhd width/height are 16.16 display values, not encoded pixels. A valid
 // non-square pixel aspect ratio can make tkhd fractional. The H.264
 // VisualSampleEntry describes the actual stored dimensions at +24/+26.
 const tkhd=one(children(b,trak),'tkhd');check(tkhd.end-tkhd.body>=8&&b.readUInt32BE(tkhd.end-8)>0&&b.readUInt32BE(tkhd.end-4)>0,'invalid MP4 display dimensions');
 check(entries.length===1&&entries[0].end-entries[0].body>=28,'expected one video sample description');
 const sample=entries[0];
 return {type,formats,width:b.readUInt16BE(sample.body+24),height:b.readUInt16BE(sample.body+26)};
}
export function inspectMp4(bytes){
 const top=boxes(bytes);
 check(top[0]?.type==='ftyp','expected MP4 file brand');
 const moov=one(top,'moov'),mdat=top.filter(x=>x.type==='mdat');
 check(mdat.length>0&&mdat.every(x=>moov.end<=x.start)&&mdat.some(x=>x.end-x.body>1000),'expected fast-start MP4 with nonempty media after moov');
 const tree=children(bytes,moov),mvhd=one(tree,'mvhd'),v=bytes[mvhd.body];
 check(v===0||v===1,'invalid MP4 movie header version');
 const timescaleOffset=mvhd.body+(v===0?12:20),durationOffset=timescaleOffset+4;
 check(mvhd.end-durationOffset>=(v===0?4:8),'truncated MP4 movie duration');
 const timescale=bytes.readUInt32BE(timescaleOffset),duration=v===0?bytes.readUInt32BE(durationOffset):Number(bytes.readBigUInt64BE(durationOffset));
 check(timescale>0&&Number.isSafeInteger(duration),'invalid MP4 movie clock');
 const durationMs=Math.round(duration*1000/timescale);
 check(durationMs>=5000&&durationMs<=180000,'demo duration must be 5 seconds to 3 minutes');
 const tracks=tree.filter(x=>x.type==='trak').map(t=>sampleType(bytes,t)).filter(Boolean);
 const video=tracks.filter(x=>x.type==='vide'),audio=tracks.filter(x=>x.type==='soun');
 check(video.length===1&&audio.length===1,'expected one actual video and one audio track');
 check(video[0].formats.every(x=>['avc1','avc3'].includes(x))&&audio[0].formats.every(x=>x==='mp4a'),'expected browser-compatible H.264 video and MP4 audio');
 const {width,height}=video[0];
 check(Number.isInteger(width)&&Number.isInteger(height)&&width>=320&&height>=320&&width<=3840&&height<=3840,'invalid encoded video size');
 return {durationMs,width,height};
}
export function inspectJpeg(bytes){
 check(bytes.length>=10&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes.at(-2)===0xff&&bytes.at(-1)===0xd9,'poster must be a complete JPEG');
 let p=2;
 while(p+3<bytes.length){
  check(bytes[p]===0xff,'invalid JPEG marker');while(bytes[p]===0xff)p++;
  const mark=bytes[p++];
  if(mark===0xd9||mark===0xda)break;
  if(mark===0x01||(mark>=0xd0&&mark<=0xd7))continue;
  const len=bytes.readUInt16BE(p);check(len>=2&&p+len<=bytes.length,'invalid JPEG segment');
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(mark)){
   check(len>=8,'invalid JPEG dimensions');const height=bytes.readUInt16BE(p+3),width=bytes.readUInt16BE(p+5);
   check(width>=240&&height>=240&&width<=3840&&height<=3840,'poster dimensions out of bounds');return {width,height};
  }
  p+=len;
 }
 fail('no image dimensions in JPEG poster');
}
const stamp=/^(?:(\d{2,}):)?(\d{2}):(\d{2})\.(\d{3})$/;
function millis(value){
 const result=value.match(stamp);check(result,'invalid WebVTT timestamp');
 const [,h,m,s,ms]=result;check(Number(m)<60&&Number(s)<60,'invalid WebVTT minute or second');
 return ((Number(h||0)*60+Number(m))*60+Number(s))*1000+Number(ms);
}
export function inspectVtt(bytes,durationMs){
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 check(/^WEBVTT(?:[ \t][^\n]*)?\n\n/.test(text),'caption file must start with WEBVTT and a blank line');
 check(!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text),'caption contains control characters');
 const blocks=text.split(/\n{2,}/).slice(1),cues=[];let lastStart=-1;
 for(const block of blocks){
  const lines=block.split('\n');
  if(/^NOTE(?:\s|$)/.test(lines[0]))continue;
  check(!/^(STYLE|REGION)(?:\s|$)/.test(lines[0]),'caption style or region blocks not supported');
  const t=lines[0].includes('-->')?0:1;
  check(lines[t],'missing caption timing');
  const timing=lines[t].match(/^(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/);check(timing,'invalid caption timing');
  const start=millis(timing[1]),end=millis(timing[2]),copy=lines.slice(t+1).join('\n').trim();
  check(start>=lastStart&&end>start&&end<=durationMs+250&&start<durationMs,'caption cue outside movie clock or not ordered');
  check(copy.length>0&&copy.length<=1000,'empty or overlong caption cue');
  cues.push({start,end,text:copy});lastStart=start;
 }
 check(cues.length>0&&cues.length<=500,'expected nonempty bounded captions');
 return cues;
}
export function describe(publicDir,id){
 const video=regular(asset(publicDir,id,'video'),maxBytes.video),poster=regular(asset(publicDir,id,'poster'),maxBytes.poster),captions=regular(asset(publicDir,id,'captions'),maxBytes.captions);
 const media=inspectMp4(video),pic=inspectJpeg(poster);
 check(Math.abs((pic.width/pic.height)/(media.width/media.height)-1)<0.06,'poster aspect ratio must match video');
 const cues=inspectVtt(captions,media.durationMs);
 return {media:{...media,video:info(video),poster:info(poster),captions:info(captions)},cues};
}
export function reviewedItems(publicDir,manifest){
 if(manifest===undefined)manifest=JSON.parse(regular(path.join(publicDir,folder,'manifest.json'),64*1024).toString('utf8'));
 check(exact(manifest,['schemaVersion','items'])&&manifest.schemaVersion===1&&Array.isArray(manifest.items)&&manifest.items.length>=2&&manifest.items.length<=3,'manifest must contain two or three reviewed demonstrations');
 const seen=new Set();let last=-1;
 return manifest.items.map(item=>{
  check(exact(item,['id','title','scope','rights','media'])&&ids.includes(item.id)&&plain(item.title,90)&&plain(item.scope,260),'invalid demo entry');
  const index=ids.indexOf(item.id);check(!seen.has(item.id)&&index>last,'demo IDs must be distinct, in fixed editorial order');seen.add(item.id);last=index;
  const rights=item.rights;check(exact(rights,['originalStudio','clientCommission','reviewed','note'])&&rights.originalStudio===true&&rights.clientCommission===false&&rights.reviewed===true&&plain(rights.note,350),'exact source-rights review and original/non-client status required');
  const result=describe(publicDir,item.id),expected=result.media,actual=item.media;
  check(exact(actual,['durationMs','width','height','video','poster','captions']),'invalid measured media manifest');
  for(const key of ['durationMs','width','height'])check(actual[key]===expected[key],key+' does not match actual bytes');
  for(const key of ['video','poster','captions'])check(exact(actual[key],['bytes','sha256'])&&actual[key].bytes===expected[key].bytes&&actual[key].sha256===expected[key].sha256,key+' hash or byte size does not match actual bytes');
  return {...item,cues:result.cues,kind:kinds[item.id]};
 });
}
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const runtime=(ms,roundUp=true)=>{const n=(roundUp?Math.ceil:Math.floor)(ms/1000);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')};
const label=media=>media.width>media.height?'Landscape':media.width<media.height?'Vertical':'Square';
function card(item,index){
 const {id,title,scope,media,rights,cues,kind}=item,stem='/'+folder+'/'+id;
 const captions=cues.map(c=>'<li><span>'+runtime(c.start,false)+'</span> '+esc(c.text).replace(/\n/g,'<br>')+'</li>').join('\n');
 return `<article class="case${index===0?' case-featured':''}" id="${id}" aria-labelledby="${id}-title">
  <div class="screen ${label(media).toLowerCase()}"><video controls playsinline preload="none" width="${media.width}" height="${media.height}" poster="${stem}.jpg" aria-label="${esc(title)} — ${esc(kind)}">
   <source src="${stem}.mp4" type="video/mp4">
   <track src="${stem}.vtt" kind="captions" srclang="en" label="English">
   Your browser does not support embedded video. <a href="${stem}.mp4">Open the MP4</a>.
  </video></div>
  <div class="case-copy">
   <div class="meta"><span>${esc(kind)}</span><span>${runtime(media.durationMs)} · ${label(media)}</span></div>
   <h2 id="${id}-title">${esc(title)}</h2>
   <p class="scope">${esc(scope)}</p>
   <p class="proof">Original studio demonstration · Not a client commission</p>
   <p class="facts">${media.width} × ${media.height} · Sound · English captions</p>
   <div class="small-links"><a href="${stem}.mp4">Open MP4</a><a href="${stem}.vtt" download>Download captions</a></div>
   <details><summary>Read caption transcript</summary><ol class="transcript">${captions}</ol></details>
   <details><summary>Source &amp; usage note</summary><p>${esc(rights.note)}. Viewing does not grant advertising, media, or republication rights.</p></details>
  </div>
 </article>`;
}
export function render(items){
 const featured='/'+folder+'/'+items[0].id+'.jpg',cards=items.map(card).join('\n');
 const kindsShown=items.map(x=>x.kind.toLowerCase()).join(' · ');
 return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#110b1c">
<title>Lityfied Studios × Lit Gnosis — Original Creative Showcase</title>
<meta name="description" content="First-party Lityfied Studios and Lit Gnosis original creative demonstrations with sound and captions. Explore spec commercial, gameplay and production work as available.">
<link rel="canonical" href="https://lityfied.com/studio-licensing/creative-reel">
<meta property="og:type" content="website"><meta property="og:title" content="Lityfied Studios × Lit Gnosis — Original Creative Showcase"><meta property="og:description" content="Original studio demonstrations, not commissioned client work.">
<meta property="og:image" content="https://lityfied.com${featured}">
<link rel="icon" href="/creator-lab/icon.svg"><link rel="stylesheet" href="/studio-licensing/creative-reel.css"></head>
<body><a class="skip" href="#main">Skip to showcase</a>
<header class="mast"><div class="shell mast-inner"><a class="mark" href="/studio-licensing"><img src="/creator-lab/icon.svg" alt="" width="36" height="36"><span>LITYFIED STUDIOS <b>× LIT GNOSIS</b></span></a><nav aria-label="Professional studio"><a href="/studio-licensing">Studio &amp; licensing</a><a href="/gaming">Gaming portfolio</a><a class="nav-action" href="/commercial-studio.html#brief-builder">Brief the studio</a></nav></div></header>
<main id="main" class="shell"><section class="intro" aria-labelledby="main-title"><p class="kicker"><span></span> AWAKEN • PROTECT • EVOLVE</p><h1 id="main-title">Lityfied Studios × Lit Gnosis <em>— Original Creative Showcase</em></h1><p class="lead">Playable original work: ${esc(kindsShown)}. Sound and English captions included; an optional CC track is available.</p><p class="disclosure">Original demonstrations only: no client commissions, paid campaigns or reported marketing results.</p><div class="actions"><a class="primary" href="/commercial-studio.html#brief-builder">Project inquiry</a><a class="secondary" href="/studio-licensing/sponsor-one-sheet.pdf">Sponsor kit (PDF)</a></div></section>
<section class="showcase count-${items.length}" aria-label="Original playable demonstrations">${cards}</section>
<section class="ecosystem" aria-labelledby="ecosystem-title"><p class="kicker">LIVE ECOSYSTEM</p><h2 id="ecosystem-title">Explore what is live today.</h2><div class="ecosystem-grid">
 <article><h3><a href="/watch">Watch</a></h3><p>Licensed and credited interview programming and scheduled viewing. Separate from the original creative examples here.</p></article>
 <article><h3><a href="/arcade">Arcade</a></h3><p>Play the existing browser games. Try the real experience rather than relying on the showcase.</p></article>
 <article><h3><a href="/watch/studio">Creator Studio</a></h3><p>Explore working local editing and creator tools. Hosted feature-length rendering or public uploads are not implied.</p></article>
 <article><h3><a href="https://litgnosis.com/command-center">Lit Gnosis command center</a></h3><p>Explore the publishing and personal-education ecosystem founded by Joey Sosa.</p></article>
 </div></section>
<section class="closing" aria-labelledby="close-title"><p class="kicker">MAKE SOMETHING ORIGINAL</p><h2 id="close-title">Let’s scope the next concept.</h2><p>Share your brief, audience, intended channel, deliverables and timing. The studio confirms availability, usage terms, revisions and quote before a commercial commitment.</p><div class="actions"><a class="primary" href="/commercial-studio.html#brief-builder">Open studio inquiry</a><a class="secondary" href="/studio-licensing">Studio &amp; licensing portal</a><a class="secondary" href="/sponsors">Sponsorship options</a></div></section></main>
<footer class="shell footer"><strong>LITYFIED STUDIOS × LIT GNOSIS</strong><p>Owned by Joey Sosa (@JoeyGotMeLit) · Living Intentionally Today</p><a href="/legal/privacy">Privacy</a></footer></body></html>\n`;
}
export function build(publicDir=defaultPublic,{checkOnly=false}={}){
 const items=reviewedItems(publicDir),html=render(items),dest=path.join(publicDir,output);
 if(checkOnly)check(regular(dest,512*1024).toString('utf8')===html,'generated page stale; run --write with the exact reviewed assets and commit the result');
 else fs.writeFileSync(dest,html);
 return {items,html};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const args=process.argv.slice(2),flag=args[0],dirIndex=args.indexOf('--public-dir');
  const publicDir=dirIndex<0?defaultPublic:path.resolve(args[dirIndex+1]);
  if(flag==='--describe'){const id=args[1];console.log(JSON.stringify(describe(publicDir,id).media,null,2));}
  else if(flag==='--write'||flag==='--check'){const {items}=build(publicDir,{checkOnly:flag==='--check'});console.log('Creative reel '+(flag==='--check'?'verified':'generated')+': '+items.map(x=>x.id+' ('+runtime(x.media.durationMs)+')').join(', '));}
  else fail('Use --describe DEMO_ID, --write, or --check');
 }catch(error){console.error(error.message);process.exitCode=1;}
}
