import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {parseMaster,parseMedia,nativeURL,validateRecord,validateProbe,validateCaptions,packageDigest,sha256,nativeCandidate} from '../ops/native-tv/native-tv-core.mjs';
import {verifyRemote,measure,inspectLocal} from '../ops/native-tv/prepare.mjs';
const master='#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-INDEPENDENT-SEGMENTS\n#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=640x360,CODECS="avc1.64001f,mp4a.40.2"\nv0/index.m3u8\n\n#EXT-X-STREAM-INF:BANDWIDTH=2700000,RESOLUTION=1280x720,CODECS="avc1.64001f,mp4a.40.2"\nv1/index.m3u8\n';
const rendition='#EXTM3U\n#EXT-X-VERSION:6\n#EXT-X-TARGETDURATION:4\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n#EXT-X-INDEPENDENT-SEGMENTS\n#EXTINF:4.000000,\nseg-00000.ts\n#EXTINF:4.000000,\nseg-00001.ts\n#EXT-X-ENDLIST\n';
const caption='1\n00:00:00,000 --> 00:00:02,000\nA fictional test cue.\n\n2\n00:00:03,000 --> 00:00:04,000\nAnother test cue.\n';
const today=new Date().toISOString().slice(0,10);
const approval=()=>({id:'fixture-only',title:'Synthetic private fixture, not a real title',sourceSha256:'a'.repeat(64),packageSha256:'b'.repeat(64),durationSeconds:600,language:'en',rights:{script:true,footage:true,audio:true,music:true,artwork:true,captions:true,voiceAndLikeness:true,nativeDeviceTest:true},approval:{scope:'private-device-test-only',decisionRef:'TEST FIXTURE ONLY; no actual rights or acceptance',reviewedDate:today,expiresDate:today,territory:'US',audience:'adult'},captionPath:'captions-en.srt'});
test('two distinct adaptive rungs, VOD and bounds',()=>{
 const v=parseMaster(master);assert.equal(v.length,2);assert.equal(v[1].height,720);assert.equal(parseMedia(rendition).duration,8);
 for(const bad of [
 master.replace('1280x720','960x540'),master.replace('2700000','900000'),
 master.replace('v0/index.m3u8','../outside.m3u8'),master.replace('v0/index.m3u8','https://example.org/movie.m3u8'),
 master.replace('v0/index.m3u8','/v0/index.m3u8'),master.replace('v0/index.m3u8','v0/%2e%2e/index.m3u8'),
 master.replace('v0/index.m3u8','v0/index.m3u8?secret=1'),master.replace('v0/index.m3u8','v0/index.m3u8\n#EXT-X-KEY:URI="https://evil.test/key"')
 ])assert.throws(()=>parseMaster(bad));
 for(const bad of [rendition.replace('#EXT-X-ENDLIST',''),rendition.replace('#EXT-X-INDEPENDENT-SEGMENTS',''),rendition.replace('VOD','EVENT'),
 rendition.replace('seg-00000.ts','../../secret.ts'),rendition.replace('seg-00000.ts','https://example.org/a.ts'),rendition.replace('seg-00000.ts','seg-00000.m4s'),rendition.replace('seg-00000.ts','seg-00001.ts'),rendition.replace('4.000000','10.000000')])assert.throws(()=>parseMedia(bad));
});
test('exact rights, digest, scope and first-party URL gates',()=>{
 const r=approval();assert.equal(validateRecord(r),r);
 assert.equal(nativeURL(r.id,'v0/index.m3u8'),'https://lityfied.com/universe/hls/native-private/fixture-only/v0/index.m3u8');
 for(const bad of [
 {...r,id:undefined},{...r,sourceSha256:'bad'},{...r,durationSeconds:34},{...r,rights:{...r.rights,music:false}},
 {...r,approval:{...r.approval,expiresDate:'2020-01-01'}},{...r,approval:{...r.approval,scope:'commercial'}},
 {...r,approval:{...r.approval,audience:'kids'}},{...r,approval:{...r.approval,territory:'worldwide'}},{...r,extra:'surprise'}
 ])assert.throws(()=>validateRecord(bad));
 assert.throws(()=>nativeURL('../id','master.m3u8'));assert.throws(()=>nativeURL(r.id,'../master.m3u8'));
 assert.throws(()=>nativeCandidate(r,{...r,allExactFiles:true,liveVerified:false}));
 const c=nativeCandidate(r,{...r,allExactFiles:true,liveVerified:true});assert.equal(c.scope,'private-device-test-only');assert.equal(c.streamFormat,'hls');assert.ok(c.validUntilEpochSeconds>=Math.floor(Date.now()/1000));
 assert.ok(!('rights' in c)&&!('approval' in c)&&!('sourceSha256' in c));
 assert.equal(validateCaptions(caption,8),2);
 assert.throws(()=>validateCaptions(caption.replace('00:00:04,000','00:00:40,000'),8));
 assert.throws(()=>validateCaptions(caption.replace('\n2\n','\n1\n'),8));
});
test('deterministic file ledger, audio/video profile restrictions',()=>{
 const list=[{path:'a.ts',bytes:2,sha256:'a'.repeat(64)},{path:'b.ts',bytes:2,sha256:'b'.repeat(64)},{path:'c.ts',bytes:2,sha256:'c'.repeat(64)}];
 assert.equal(packageDigest(list),packageDigest([...list].reverse()));assert.notEqual(packageDigest(list),packageDigest([{...list[0],bytes:3},list[1],list[2]]));
 assert.throws(()=>packageDigest([list[0],list[1],list[0]]));
 const p={streams:[{codec_type:'video',codec_name:'h264',pix_fmt:'yuv420p',width:1280,height:720},{codec_type:'audio',codec_name:'aac',channels:2,sample_rate:'48000'}],format:{duration:'600.2'}};
 assert.equal(validateProbe(p,{duration:600}),600.2);assert.throws(()=>validateProbe({...p,streams:[p.streams[0]]},{duration:600}));
 assert.throws(()=>validateProbe({...p,streams:[{...p.streams[0],codec_name:'vp8'},p.streams[1]]},{duration:600}));
 assert.throws(()=>validateProbe(p,{duration:610}));assert.throws(()=>validateProbe(p,{duration:600,width:640,height:360}));
});
test('bounded mock-only delivery checks exact manifests, ranged segments, no redirects, no secrets',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lity-native-fixture-'));
 try{
 const assets={'master.m3u8':Buffer.from(master),'v0/index.m3u8':Buffer.from(rendition),'v1/index.m3u8':Buffer.from(rendition),'captions-en.srt':Buffer.from(caption),'v0/seg-00000.ts':Buffer.alloc(4096,0x11),'v1/seg-00000.ts':Buffer.alloc(4096,0x22)};
 const entries=[];for(const [rel,b] of Object.entries(assets)){const f=path.join(root,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b);entries.push({path:rel,bytes:b.length,sha256:sha256(b)})}
 const r={...approval(),packageSha256:packageDigest(entries)};
 const receipt={root,durationSeconds:r.durationSeconds,sourceSha256:r.sourceSha256,packageSha256:r.packageSha256,allExactFiles:true,entries,variants:parseMaster(master),sampleSegments:['v0/seg-00000.ts','v1/seg-00000.ts']};
 let calls=0;
 const mock=async(url,init)=>{calls++;assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.ok(!('Authorization' in init.headers));
 const rel=url.slice(nativeURL(r.id,'master.m3u8').length-'master.m3u8'.length),b=assets[rel];
 assert.ok(b,rel);
 const seg=rel.endsWith('.ts'),mime=seg?'video/mp2t':rel.endsWith('.srt')?'application/x-subrip':'application/vnd.apple.mpegurl',body=seg?b.subarray(0,1024):b;
 const headers={'content-type':mime,'content-length':String(body.length)};
 if(seg){assert.equal(init.headers.Range,'bytes=0-1023');headers['content-range']='bytes 0-1023/'+b.length}
 const response=new Response(body,{status:seg?206:200,headers});
 return {redirected:false,url,status:response.status,headers:response.headers,body:response.body};
 };
 const checked=await verifyRemote(r,receipt,mock);assert.equal(checked.liveVerified,true);assert.equal(calls,6);assert.equal(checked.liveProbe.segmentSamples,2);
 assert.equal(nativeCandidate(r,checked).url,nativeURL(r.id,'master.m3u8'));
 await assert.rejects(verifyRemote(r,receipt,async(u,i)=>({...await mock(u,i),redirected:true})),/redirected/);
 await assert.rejects(verifyRemote(r,receipt,async(u,i)=>{const res=await mock(u,i);return {...res,headers:new Headers({'content-type':'text/html','content-length':'10'})}}),/MIME/);
 await assert.rejects(verifyRemote(r,receipt,async(u,i)=>{const res=await mock(u,i);return {...res,body:new Response(Buffer.alloc(Number(res.headers.get('content-length')),65)).body}}),/differs/);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
test('existing 34-second published fMP4 preview cannot be relabelled private carriage',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lity-native-preview-'));
 try{const src=new URL('../public/universe/hls/borrowed-door/master.m3u8',import.meta.url);
 fs.writeFileSync(path.join(root,'master.m3u8'),fs.readFileSync(src));fs.writeFileSync(path.join(root,'master-source.mp4'),'test sentinel');
 await assert.rejects(inspectLocal(root),/adaptive ladder with HD required/);
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
test('source scaffold is private and cannot load web discovery, a platform or autoplay on launch',()=>{
 const read=n=>fs.readFileSync(new URL('../ops/native-tv/roku-scaffold/'+n,import.meta.url),'utf8');
 const brs=read('components/PrivateTV.brs'),xml=read('components/PrivateTV.xml');
 assert.match(read('manifest'),/ui_resolutions=fhd/);assert.match(brs,/pkg:\/catalog\.json/);
 assert.match(brs,/private-device-test-only/);assert.match(brs,/item\.duration < 600/);
 assert.match(brs,/https:\/\/lityfied\.com\/universe\/hls\/native-private\//);
 assert.match(brs,/buttonSelected.*beginPlayback/);assert.match(xml,/Video id="video" visible="false"/);
 assert.match(brs,/state = "error"/);assert.match(brs,/key = "back"/);assert.ok(!/youtube|drive\.google|tv-feed|watch\/guide|adserver/i.test(brs));
 assert.equal(fs.existsSync(new URL('../ops/native-tv/roku-scaffold/catalog.json',import.meta.url)),false);
});
test('real local H.264/AAC and existing MPEG-TS pipeline synthetic smoke', {timeout:120000},t=>{
 const installed=spawnSync('ffmpeg',['-version']).status===0&&spawnSync('ffprobe',['-version']).status===0;
 if(!installed){if(process.env.NATIVE_TV_QA_REQUIRE_FFMPEG==='1')assert.fail('ffmpeg/ffprobe required on native QA runner');t.skip('FFmpeg not installed in this runner');return}
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lity-native-decode-'));
 try{const f=path.join(root,'fixture.mp4');
 const result=spawnSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color=c=black:s=1280x720:r=24','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','9','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-c:a','aac','-ac','2',f],{timeout:60000});
 assert.equal(result.status,0,result.stderr?.toString());assert.ok(measure(f,{duration:9},'mov,mp4,m4a,3gp,3g2,mj2')>8.9);
 const bundle=path.join(root,'ts');
 const transcode=spawnSync('bash',[new URL('../pipeline/transcode-hls.sh',import.meta.url).pathname,f,bundle],{timeout:90000});
 assert.equal(transcode.status,0,transcode.stderr?.toString());
 const variants=parseMaster(fs.readFileSync(path.join(bundle,'master.m3u8'),'utf8'));
 for(const v of variants){
 const m=parseMedia(fs.readFileSync(path.join(bundle,v.path),'utf8'));
 assert.ok(m.duration>=8.9&&m.duration<=9.1);
 assert.ok(measure(path.join(bundle,v.path),{duration:m.duration,width:v.width,height:v.height},'hls,mpegts')>=8);
 }
 const corrupt=path.join(root,'bad.mp4');fs.writeFileSync(corrupt,'not a real video');
 assert.throws(()=>measure(corrupt,{duration:2},'mov,mp4,m4a,3gp,3g2,mj2'));
 }finally{fs.rmSync(root,{recursive:true,force:true})}
});
