#!/usr/bin/env node
// Operator-only offline QA / explicit bounded delivery smoke. Never uploads, deploys or signs.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {parseMaster,parseMedia,validateRecord,validateProbe,validateCaptions,packageDigest,sha256,nativeURL,nativeCandidate,relativeFile} from './native-tv-core.mjs';
const rootRepo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const fail=m=>{throw Error('Native TV preparation: '+m)};
const ensure=(a,m)=>{if(!a)fail(m)};
const MAX_FILE=8*1024*1024*1024,MAX_BUNDLE=24*1024*1024*1024,MAX_FILES=15000;
const decoder=new TextDecoder('utf-8',{fatal:true});
const sameFile=(root,relative)=>{
 relativeFile(relative,relative.slice(relative.lastIndexOf('.')));
 let current=root;
 for(const part of relative.split('/')){current=path.join(current,part);const st=fs.lstatSync(current);ensure(!st.isSymbolicLink(),'symlink component rejected');}
 const st=fs.statSync(current);ensure(st.isFile()&&st.size>0&&st.size<=MAX_FILE,'invalid package file');
 ensure(fs.realpathSync(current)===current,'path escapes private package');
 return {file:current,size:st.size};
};
const small=(root,rel,max=262144)=>{const p=sameFile(root,rel);ensure(p.size<=max,'text asset exceeds limit');return fs.readFileSync(p.file)};
const hashFile=p=>new Promise((resolve,reject)=>{const h=createHash('sha256');const s=fs.createReadStream(p.file);s.on('data',d=>h.update(d));s.on('error',reject);s.on('end',()=>resolve(h.digest('hex')))});
function run(command,args,timeout){const r=spawnSync(command,args,{encoding:'utf-8',maxBuffer:1024*1024,timeout,stdio:['ignore','pipe','pipe']});ensure(!r.error&&r.status===0,command+' did not complete cleanly');return r.stdout;}
function measure(file,expected,inputFormat){
 const input=['-protocol_whitelist','file,crypto,data','-format_whitelist',inputFormat,'-i',file];
 const probe=JSON.parse(run('ffprobe',['-v','error',...input,'-show_streams','-show_format','-of','json'],120000));
 const duration=validateProbe(probe,expected);
 // Every rendition and approved master must decode completely without error. Local files only.
 run('ffmpeg',['-nostdin','-v','error','-xerror',...input,'-map','0:v:0','-map','0:a:0','-f','null','-'],Math.min(3*60*60*1000,Math.max(120000,Math.ceil(duration*5000))));
 return duration;
}
function privateRoot(input){const p=fs.realpathSync(input);ensure(fs.lstatSync(input).isDirectory()&&!fs.lstatSync(input).isSymbolicLink(),'use a regular private bundle directory');ensure(!p.startsWith(rootRepo+path.sep)&&p!==rootRepo,'bundle must be outside the repository');return p;}
const toText=b=>decoder.decode(b);
export async function inspectLocal(input){
 const root=privateRoot(input),masterFile=sameFile(root,'master-source.mp4');
 const variants=parseMaster(toText(small(root,'master.m3u8')));
 let duration=null,total=0;
 const entries=[],seen=new Set(),add=async rel=>{
  ensure(!seen.has(rel),'duplicate file path');seen.add(rel);
  const p=sameFile(root,rel);total+=p.size;
  ensure(total<=MAX_BUNDLE&&seen.size<=MAX_FILES,'private package cap exceeded');
  entries.push({path:rel,bytes:p.size,sha256:await hashFile(p)});
 };
 await add('master.m3u8');
 const sampleSegments=[];
 for(const variant of variants){
  const playlist=parseMedia(toText(small(root,variant.path)));
  ensure(playlist.duration>=600&&playlist.duration<=14400,'not a 10-minute to four-hour program');
  if(duration===null)duration=playlist.duration;
  else ensure(Math.abs(duration-playlist.duration)<=1,'rendition lengths differ');
  await add(variant.path);
  const dirname=path.posix.dirname(variant.path);
  const rel=s=>dirname==='.'?s:dirname+'/'+s;
  for(const seg of playlist.segments)await add(rel(seg.path));
  sampleSegments.push(rel(playlist.segments[0].path),rel(playlist.segments.at(-1).path));
  measure(sameFile(root,variant.path).file,{duration:playlist.duration,width:variant.width,height:variant.height},'hls,mpegts');
 }
 const sourceDuration=measure(masterFile.file,{duration},'mov,mp4,m4a,3gp,3g2,mj2');
 const sourceSha256=await hashFile(masterFile);
 const cues=validateCaptions(toText(small(root,'captions-en.srt',2000000)),sourceDuration);
 await add('captions-en.srt');
 return {root,sourceSha256,packageSha256:packageDigest(entries),durationSeconds:sourceDuration,variants,entries,sampleSegments,captionCues:cues,totalPackagedBytes:total,allExactFiles:true,liveVerified:false};
}
function validateExact(record,receipt){
 validateRecord(record);
 ensure(record.sourceSha256===receipt.sourceSha256&&record.packageSha256===receipt.packageSha256&&record.durationSeconds===receipt.durationSeconds,'owner-reviewed source/package digest or duration differs from local evidence');
}
async function readResponse(response,max){
 const length=Number(response.headers.get('content-length'));
 ensure(Number.isSafeInteger(length)&&length>0&&length<=max,'missing or oversized HTTP Content-Length');
 const chunks=[];let total=0;const reader=response.body?.getReader();ensure(reader,'missing HTTP body');
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();fail('HTTP cap exceeded')}chunks.push(value)}}finally{reader.releaseLock()}
 ensure(total===length,'unexpected HTTP body length');
 return Buffer.concat(chunks.map(b=>Buffer.from(b)));
}
const MIME={m3u8:/^(?:application\/(?:vnd\.apple\.mpegurl|x-mpegurl)|audio\/(?:mpegurl|x-mpegurl))(?:;|$)/i,srt:/^(?:application\/x-subrip|application\/octet-stream|text\/(?:plain|x-subrip))(?:;|$)/i,ts:/^(?:video\/mp2t|application\/octet-stream)(?:;|$)/i};
async function verifyRemote(r,receipt,request=fetch){
 validateExact(r,receipt);
 const inventory=new Map(receipt.entries.map(e=>[e.path,e]));
 const metadata=['master.m3u8',...receipt.variants.map(v=>v.path),r.captionPath];
 const samples=[...new Set(receipt.sampleSegments)];
 const deadline=Date.now()+90000;
 let bytes=0,requests=0;
 for(const rel of [...metadata,...samples]){
  ensure(Date.now()<deadline&&requests<21,'delivery verification bound exceeded');
  const entry=inventory.get(rel);ensure(entry,'unknown file in receipt');
  const url=nativeURL(r.id,rel),ext=rel.split('.').at(-1),isSegment=ext==='ts',max=isSegment?Math.min(entry.bytes,1024):Math.min(entry.bytes,2000000);
  const headers={Accept:'*/*','Accept-Encoding':'identity'};
  if(isSegment)headers.Range='bytes=0-'+String(max-1);
  const response=await request(url,{method:'GET',headers,redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(Math.min(7000,Math.max(1,deadline-Date.now())))});
  requests++;ensure(!response.redirected&&response.url===url&&response.status===(isSegment?206:200)&&MIME[ext]?.test(response.headers.get('content-type')||''),'incorrect status, redirected, wrong host, or unexpected MIME type');
  const encoding=response.headers.get('content-encoding');ensure(!encoding||encoding==='identity','encoded response cannot verify exact bytes');
  if(isSegment)ensure(response.headers.get('content-range')==='bytes 0-'+String(max-1)+'/'+entry.bytes,'incorrect range or source size');
  const body=await readResponse(response,max);bytes+=body.length;
  ensure(bytes<=4000000,'delivery verification byte cap exceeded');
  if(isSegment){const p=sameFile(receipt.root,rel);const expected=Buffer.alloc(max);const fd=fs.openSync(p.file,'r');try{ensure(fs.readSync(fd,expected,0,max,0)===max,'short local sample')}finally{fs.closeSync(fd)}ensure(body.equals(expected),'remote segment prefix differs');}
  else ensure(body.length===entry.bytes&&sha256(body)===entry.sha256,'remote playlist/caption differs');
 }
 return {...receipt,liveVerified:true,liveProbe:{requests,bytes,metadataFiles:metadata.length,segmentSamples:samples.length,scope:'exact playlists and captions; first 1 KiB of first and last MPEG-TS segment per rendition; not whole-stream/device certification'}};
}
function publicReceipt(r){const {root,entries,sampleSegments,...out}=r;return {...out,files:entries.length,scope:'Technical QA only; no publication, app signing, redistribution or commercial license.'}}
function recordFrom(file){const st=fs.statSync(file);ensure(st.isFile()&&st.size>0&&st.size<=16384,'invalid private approval file');const absolute=fs.realpathSync(file);ensure(!absolute.startsWith(rootRepo+path.sep),'keep owner decisions outside repository');return JSON.parse(fs.readFileSync(absolute,'utf8'))}
function prepareOutput(output,catalog){
 const dest=path.resolve(output),parent=fs.realpathSync(path.dirname(dest));
 ensure(dest===path.join(parent,path.basename(dest))&&!dest.startsWith(rootRepo+path.sep)&&dest!==rootRepo,'output must be outside the repository, not via symlink');
 fs.mkdirSync(dest,{recursive:false,mode:0o700});
 const scaffold=path.join(rootRepo,'ops/native-tv/roku-scaffold');
 fs.cpSync(scaffold,dest,{recursive:true,errorOnExist:true,force:false});
 fs.writeFileSync(path.join(dest,'catalog.json'),JSON.stringify({schema:1,scope:'private-device-test-only',titles:[catalog]})+'\n',{flag:'wx',mode:0o600});
}
export async function main(args){
 const [command,...rest]=args;
 if(command==='inspect'&&rest.length===1){const q=await inspectLocal(rest[0]);console.log(JSON.stringify(publicReceipt(q),null,2));return}
 if(command==='audit'&&rest.length===2){const record=recordFrom(rest[0]);const q=await inspectLocal(rest[1]);validateExact(record,q);console.log(JSON.stringify(publicReceipt(q),null,2));return}
 if(command==='prepare-private-roku'&&rest.length===4&&rest[3]==='--verify-live'){
  const record=recordFrom(rest[0]);const q=await inspectLocal(rest[1]);const checked=await verifyRemote(record,q);
  prepareOutput(rest[2],nativeCandidate(record,checked));console.log(JSON.stringify(publicReceipt(checked),null,2));return;
 }
 fail('Usage: node ops/native-tv/prepare.mjs inspect PRIVATE_BUNDLE | audit PRIVATE_APPROVAL_JSON PRIVATE_BUNDLE | prepare-private-roku PRIVATE_APPROVAL_JSON PRIVATE_BUNDLE NEW_PRIVATE_DIR --verify-live');
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})}
export {verifyRemote,validateExact,publicReceipt,measure};
