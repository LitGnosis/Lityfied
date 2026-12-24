#!/usr/bin/env node
// Source-only, fixed public allowlist. FFprobe + full FFmpeg decode required.
// Usage: node scripts/generate-screening-technical-manifest.mjs --write
// CI/read-only verification: node scripts/generate-screening-technical-manifest.mjs --check
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,statSync,realpathSync} from 'node:fs';
import {resolve,dirname,join,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const mode=process.argv[2]||'--check';
assert.ok(['--write','--check'].includes(mode)&&process.argv.length<=3,'Use --write or --check only.');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const publicRoot=realpathSync(join(root,'public'));
const origin='https://lityfied.com';
const U='/universe/';
const def=(id,title,programType,page,media,poster,captions,notes)=>({id,title,programType,page,media,poster,captions,notes});
const choices=[
 def('programming-episode-one','The Programming — The Signal Beneath the Signal','Published complete motion-comic episode',U+'watch-programming-episode-one.html',U+'programming-episode-one/episode.mp4',U+'programming-episode-one/poster.webp',[['en','English',U+'programming-episode-one/en.vtt']],
  'Episode 01. Public low-bandwidth 480p viewing edition. AI-assisted limited animation and synthetic English narration; no human performer or voice clone implied. Any higher-resolution or commercial delivery must be evaluated separately.'),
 def('borrowed-door','The Borrowed Door','Published animated micro-short',U+'watch-borrowed-door.html',U+'the-borrowed-door.mp4',U+'studio-front/borrowed-door-poster.webp',[['en','English',U+'the-borrowed-door-en.vtt'],['es','Spanish',U+'the-borrowed-door-es.vtt']],
  'Original narrative micro-short. The metadata describes the public MP4, not the adaptive TV variant or a commercial master.'),
 def('studio-ident','Lityfied Studio Ident','Published studio signature',U+'watch-studio-ident.html',U+'lityfied-studio-ident.mp4',U+'studio-front/ident.webp',[['en','English',U+'lityfied-studio-ident-en.vtt'],['es','Spanish',U+'lityfied-studio-ident-es.vtt']],
  'Motion-design sample; a studio signature, not a film or episode.'),
 def('programming-teaser','THE PROGRAMMING — Development Teaser','Development preview',U+'watch-programming-teaser.html',U+'studio-front/programming-teaser-inline.mp4',U+'studio-front/hero-studio.webp',[],
  'AI-assisted development preview. Not a completed feature film. No verified timed-text tracks are linked on this public page.'),
 def('vespera-seventh-window','Vespera and the Seventh Window','Published Friday Lore episode 01 short',U+'watch-vespera-seventh-window.html',U+'friday-lore/vespera-and-the-seventh-window/short.mp4',U+'friday-lore/vespera-and-the-seventh-window/poster.jpg',[['en','English',U+'friday-lore/vespera-and-the-seventh-window/en.vtt'],['es','Spanish',U+'friday-lore/vespera-and-the-seventh-window/es.vtt']],
  'Illustrated lore short. Public web edition only.'),
 def('partner-showreel','Lityfied Studio Partner Showreel','Studio portfolio reel · public sample', U+'watch-partner-showreel.html',U+'studio-front/partner-showreel.mp4',U+'studio-front/partner-showreel.webp',[['en','English',U+'studio-front/partner-showreel-en.vtt']],
  'Compilation of studio ident, development teaser, released shorts and actual browser gameplay excerpt. The reel is portfolio evidence, not a finished feature, deliverable package, or title available for licensing as one work. English track identifies reel segments, not a certified SDH transcript.')
];
function asset(webPath,extensions){
 assert.match(webPath,/^\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+$/,'Unsafe asset path');
 assert.ok(!webPath.includes('..')&&extensions.includes(extname(webPath)));
 const file=resolve(publicRoot,'.'+webPath);
 assert.ok(file.startsWith(publicRoot+sep)&&realpathSync(file)===file,'Asset must be a real file within public/');
 const st=statSync(file);assert.ok(st.isFile()&&st.size>0&&st.size<=96*1024*1024,'Unexpected public asset size');
 const data=readFileSync(file);
 return {file,data,sha256:createHash('sha256').update(data).digest('hex'),sizeBytes:st.size,url:origin+webPath};
}
const probe=(file)=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration,size,bit_rate,format_name:stream=index,codec_type,codec_name,profile,width,height,pix_fmt,avg_frame_rate,field_order,channels,channel_layout,sample_rate,bit_rate,duration','-of','json',file],{encoding:'utf8',timeout:30000}));
const n=value=>Number.isFinite(Number(value))&&value!==null&&value!==''?+Number(value).toFixed(6):null;
const text=(x)=>typeof x==='string'&&x!=='unknown'?x:null;
function stamp(s){
 const m=/^(?:(\d{2,}):)?(\d{2}):(\d{2})\.(\d{3})$/.exec(s);
 assert.ok(m,'Invalid WebVTT timestamp');
 const hours=Number(m[1]||0),min=Number(m[2]),sec=Number(m[3]),ms=Number(m[4]);
 assert.ok(min<60&&sec<60,'Invalid WebVTT timestamp range');
 return hours*3600+min*60+sec+ms/1000;
}
function timedText(data,duration){
 // Fatal UTF-8 decoding prevents replacement-character concealment.
 const contents=new TextDecoder('utf-8',{fatal:true}).decode(data).replace(/\r\n/g,'\n').replace(/^\uFEFF/,'');
 assert.match(contents,/^WEBVTT(?:[ \t][^\n]*)?\n/,'Missing WEBVTT header');
 const lines=contents.split('\n');
 let prev=-1,maxEnd=0,firstStart=null,cues=0,overlapCount=0;
 for(let i=1;i<lines.length;i++){
  if(!lines[i].includes('-->'))continue;
  const p=/^(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/.exec(lines[i].trim());
  assert.ok(p,'Malformed cue timing');
  const start=stamp(p[1]),end=stamp(p[2]);
  assert.ok(start>=prev&&end>start&&start>=0&&end<=duration+0.15,'Cue outside monotonic duration bounds');
  assert.ok(lines[i+1]&&lines[i+1].trim()&&!lines[i+1].includes('-->'),'Missing cue text');
  if(start<maxEnd)overlapCount++;
  firstStart??=start;prev=start;maxEnd=Math.max(maxEnd,end);cues++;
 }
 assert.ok(cues>0,'No timed cues');
 return {format:'WebVTT',cues,firstCueSeconds:n(firstStart),lastCueEndSeconds:n(maxEnd),overlapCount,timingCheck:'passed'};
}
function pagePath(choice){
 const path=choice.page.split('#')[0];
 return path==='/'?'/index.html':path;
}
const manifest={schemaVersion:1,scope:'First-party public viewing editions only. Public files are not commercial delivery masters or proof of rights availability.',validation:{source:'Fixed allowlist of the five public title pages and public partner showreel; local repository source assets only.',mediaChecks:'FFprobe stream and container metadata; full FFmpeg picture/audio decode with error exit; SHA-256 of exact local public file bytes.',captionChecks:'UTF-8 WebVTT structure, ordered cue starts, positive duration, cue text and ending bounds; SHA-256 of exact public track bytes. Timing and syntax only, not editorial, translation or certified SDH verification.',posterChecks:'FFprobe image dimensions and SHA-256 of public promotional image bytes. No artwork-delivery approval implied.',status:'No broadcast, commercial rights, channel placement, E&O, exclusivity or contract approval is asserted.'},titles:[]};
for(const c of choices){
 const page=asset(pagePath(c),['.html']).data.toString('utf8');
 const player=[...page.matchAll(/<video\b[^>]*>[\s\S]*?<\/video>/gi)].map(m=>m[0]).find(html=>html.includes('src="'+c.media+'"'));
 assert.ok(player&&player.includes('poster="'+c.poster+'"'),'Expected public video and poster on '+c.page);
 const tracks=[...player.matchAll(/<track\b[^>]*>/gi)].map(m=>m[0]);
 assert.equal(tracks.length,c.captions.length,'Page track count differs for '+c.id);
 const a=asset(c.media,['.mp4']), b=asset(c.poster,['.jpg','.webp','.png']);
 const info=probe(a.file), f=info.format, v=info.streams.filter(x=>x.codec_type==='video'), audio=info.streams.filter(x=>x.codec_type==='audio');
 assert.ok(f?.format_name.includes('mp4')&&n(f.duration)>0&&n(f.size)===a.sizeBytes);
 assert.equal(v.length,1,'One public picture stream expected');assert.equal(audio.length,1,'One public audio stream expected');
 assert.ok(n(v[0].width)>0&&n(v[0].height)>0&&n(audio[0].channels)>0&&n(audio[0].sample_rate)>0);
 // This verifies encoded file integrity, not editorial quality, rights or playback on all devices.
 execFileSync('ffmpeg',['-nostdin','-v','error','-xerror','-threads','2','-i',a.file,'-map','0:v:0','-map','0:a:0','-f','null','-'],{timeout:120000,stdio:['ignore','pipe','pipe']});
 const pic=probe(b.file).streams.find(x=>x.codec_type==='video');
 assert.ok(pic&&n(pic.width)>0&&n(pic.height)>0,'Invalid public artwork');
 const captions=c.captions.map(([lang,label,path])=>{
  assert.ok(tracks.some(t=>t.includes('src="'+path+'"')&&t.includes('srclang="'+lang+'"')),'Caption source missing on public page');
  const cap=asset(path,['.vtt']);return {language:lang,label,url:cap.url,bytes:cap.sizeBytes,sha256:cap.sha256,...timedText(cap.data,n(f.duration))};
 });
 const item={id:c.id,title:c.title,programType:c.programType,viewingPage:origin+c.page,notes:c.notes,
  media:{url:a.url,bytes:a.sizeBytes,sha256:a.sha256,container:'MP4',durationSeconds:n(f.duration),totalBitrateBps:n(f.bit_rate),
   video:{codec:text(v[0].codec_name),profile:text(v[0].profile),width:n(v[0].width),height:n(v[0].height),averageFrameRate:text(v[0].avg_frame_rate),pixelFormat:text(v[0].pix_fmt),fieldOrder:text(v[0].field_order),bitrateBps:n(v[0].bit_rate)},
   audio:{codec:text(audio[0].codec_name),profile:text(audio[0].profile),sampleRateHz:n(audio[0].sample_rate),channels:n(audio[0].channels),channelLayout:text(audio[0].channel_layout),bitrateBps:n(audio[0].bit_rate)}},
  publicPoster:{url:b.url,bytes:b.sizeBytes,sha256:b.sha256,width:n(pic.width),height:n(pic.height)},
  captions,sourceDecode:'passed',availability:'Public screening/portfolio viewing only; commercial rights and delivery by separate written agreement.'};
 manifest.titles.push(item);
 console.log(c.id+': '+item.media.durationSeconds+'s '+item.media.video.width+'x'+item.media.video.height+' '+captions.length+' caption tracks; full decode passed.');
}
const escape=v=>String(v??'Not reported').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const code=v=>'<code>'+escape(v)+'</code>';
const title='Lityfied Studio — public viewing-edition technical sheets';
const cell=v=>'"'+String(v??'Not reported').replace(/"/g,'""')+'"';
const csvFields=['ID','Title','Program type','Viewing URL','Media URL','Runtime seconds','Media bytes','SHA-256','Video codec','Width','Height','Average fps','Pixel format','Audio codec','Audio sample rate Hz','Audio channels','Caption languages','Caption SHA-256 by language','Caption timing checks','Poster URL','Poster dimensions','Poster SHA-256','Full source decode','Limitations'];
const csv=csvFields.map(cell).join(',')+'\r\n'+manifest.titles.map(t=>[
 t.id,t.title,t.programType,t.viewingPage,t.media.url,t.media.durationSeconds,t.media.bytes,t.media.sha256,t.media.video.codec,t.media.video.width,t.media.video.height,t.media.video.averageFrameRate,t.media.video.pixelFormat,t.media.audio.codec,t.media.audio.sampleRateHz,t.media.audio.channels,t.captions.map(c=>c.language).join('; ')||'None linked',
 t.captions.map(c=>c.language+': '+c.sha256).join('; ')||'Not applicable',
 t.captions.map(c=>c.language+': '+c.timingCheck+' ('+c.cues+' cues)').join('; ')||'No linked tracks',t.publicPoster.url,t.publicPoster.width+'x'+t.publicPoster.height,t.publicPoster.sha256,t.sourceDecode,t.notes
].map(cell).join(',')).join('\r\n')+'\r\n';
const list=manifest.titles.map(t=>'<li><a href="#'+t.id+'">'+escape(t.title)+'</a> <span>'+escape(t.programType)+'</span></li>').join('');
function detail(t){
 const m=t.media,v=m.video,a=m.audio,b=t.publicPoster;
 const specs=[
  ['Program duration',m.durationSeconds+' seconds'],['Picture',v.width+' × '+v.height+' · '+v.averageFrameRate+' fps · '+v.codec+' · '+(v.profile??'profile not reported')+' · '+(v.pixelFormat??'pixel format not reported')+' · '+(v.fieldOrder??'field order not reported')],
  ['Sound',a.codec+' · '+a.sampleRateHz+' Hz · '+a.channels+' channel(s) · '+(a.channelLayout??'layout not reported')],['Container & size',m.container+' · '+m.bytes.toLocaleString('en-US')+' bytes'],['Video SHA-256',code(m.sha256)],['Public poster',b.width+' × '+b.height+' · '+b.bytes.toLocaleString('en-US')+' bytes'],['Poster SHA-256',code(b.sha256)],['Source-file integrity','Full local picture and sound decode passed.']
 ];
 const dl=specs.map(([k,x])=>'<dt>'+escape(k)+'</dt><dd>'+(k.includes('SHA-256')?x:escape(x))+'</dd>').join('');
 const caps=t.captions.length?'<ul>'+t.captions.map(c=>'<li><strong>'+escape(c.label)+' ('+escape(c.language)+')</strong> · '+c.cues+' cues · '+c.firstCueSeconds+' to '+c.lastCueEndSeconds+' s · '+c.overlapCount+' overlaps; syntax/timing passed.<br>SHA-256: '+code(c.sha256)+'</li>').join('')+'</ul>':'<p>No linked caption tracks verified on this preview.</p>';
 const subject=encodeURIComponent('Lityfied technical delivery inquiry — '+t.title);
 const body=encodeURIComponent('Title: '+t.title+'\nCompany: \nTerritory: \nPlatform and intended use: \nProposed rights/term: \nRequested picture/audio/caption/artwork specs: \nBudget and delivery window: ');
 return '<section class="edition" id="'+t.id+'"><p class="eyebrow">'+escape(t.programType)+'</p><h2>'+escape(t.title)+'</h2><p>'+escape(t.notes)+'</p><dl>'+dl+'</dl><h3>Linked timed text</h3>'+caps+'<div class="actions"><a class="button" href="'+escape(t.viewingPage)+'">Open public viewing page</a><a class="button" href="mailto:hello@litgnosis.com?subject='+subject+'&amp;body='+body+'&amp;cc=litgnosisllc%40gmail.com">Request delivery and licensing review</a></div></section>';
}
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+'</title><meta name="description" content="Measured picture, sound, runtime, captions and public edition integrity checks for Lityfied Studio screenings."><link rel="canonical" href="'+origin+U+'screening-technical.html"><link rel="stylesheet" href="/universe/screening-slate.css"><style>main{max-width:900px}.edition{border:1px solid #665276;border-radius:.7rem;padding:clamp(.8rem,2.5vw,1.5rem);background:#21172c;margin:1.2rem 0;scroll-margin-top:1rem}.edition dl{display:grid;grid-template-columns:minmax(0,10rem) minmax(0,1fr);gap:.4rem .9rem}.edition dt{font-weight:700;color:#f4cc83}.edition dd{margin:0;color:#ddd0e2;overflow-wrap:anywhere}.edition code{font-family:ui-monospace,monospace;overflow-wrap:anywhere;word-break:break-all;font-size:.83rem}.edition li{margin:.5rem 0;overflow-wrap:anywhere}.edition h3{margin-top:1rem}#contents li{margin:.5rem 0}#contents li span{color:#ddd0e2;font-size:.9rem}@media(max-width:520px){.edition dl{grid-template-columns:1fr;gap:.15rem}.edition dd{margin-bottom:.55rem}}@media print{:root,body,main,.edition{background:white!important;color:#111!important}.edition{break-inside:avoid;border:1px solid #777}.edition dt,.edition dd,.edition p,.edition code,.edition a,h1,h2,h3,p,a,span{color:#111!important}header,footer,.actions,.skip{display:none!important}main{padding:0!important;margin:0!important;max-width:none}h1{font-size:2rem!important}.edition h2{font-size:1.35rem!important}}</style></head><body><a class="skip" href="#main">Skip to content</a><header><nav aria-label="Studio"><a class="brand" href="/">LITYFIED <span>STUDIO</span></a><a href="/watch">Watch</a><a href="/universe/screening-slate.html">Screening slate</a><a href="/rights">Rights &amp; licensing</a></nav></header><main id="main"><p class="eyebrow">Acquisition and technical review</p><h1>Public viewing-edition specifications</h1><p class="intro">Measured information for the five first-party public title pages and the public partner showreel. These are consumer viewing or portfolio copies, not approved broadcast or commercial delivery masters.</p><div class="actions"><a class="button gold" href="/universe/screening-technical-manifest.json" download>Download technical manifest (JSON)</a><a class="button" href="/universe/screening-technical-manifest.csv" download>Download technical sheet (CSV)</a></div><p>You can also print or save this page as a PDF using your browser.</p><aside class="notice"><h2>Verification boundary</h2><p>Picture, sound, duration, checksums and public poster dimensions were measured from the repository source files. Full picture and sound decoding returned zero errors. Caption checks validate UTF-8 and cue structure/timing only; translation accuracy, SDH quality, artwork delivery ratios and rights are not certified. This is not a live-delivery, placement, broadcast, E&amp;O or commercial licensing approval.</p><p>Commercial rights, territory, term, premieres, exclusivity, technical delivery specifications and any private higher-resolution screeners or masters require separate written review. A public viewing link is not permission to redistribute.</p></aside><nav id="contents" aria-label="Title index"><ul>'+list+'</ul></nav>'+manifest.titles.map(detail).join('')+'</main><footer>Lit Gnosis LLC · Lityfied Studio · <a href="/legal/privacy">Privacy</a></footer></body></html>\n';
const outputs={
 'screening-technical-manifest.json':JSON.stringify(manifest,null,2)+'\n',
 'screening-technical-manifest.csv':csv,
 'screening-technical.html':html
};
for(const [name,content] of Object.entries(outputs)){
 const dest=join(publicRoot,'universe',name);
 if(mode==='--write')writeFileSync(dest,content,{encoding:'utf8'});
 else assert.equal(readFileSync(dest,'utf8'),content,name+' drifted. Review media and regenerate using --write only after approval.');
}
console.log((mode==='--write'?'Generated':'Verified')+' 6 public viewing-edition records, printable HTML, CSV and JSON; no private material included.');
