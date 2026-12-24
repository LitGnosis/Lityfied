const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile,mkdtemp,writeFile,rm}=require('node:fs/promises');
const {tmpdir}=require('node:os');const {join}=require('node:path');
const {execFileSync}=require('node:child_process');
const HTML=`<!doctype html><meta charset="utf-8"><button id="run">Record explicit test</button><canvas id="c"></canvas><script type="module">
import {recordProject} from '/universe/anime-studio/export.mjs';
const canvas=document.querySelector('#c'),paint=canvas.getContext('2d');window.status='idle';window.progress=[];window.streams=[];
const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){const original=Audio.prototype.createMediaStreamDestination;Audio.prototype.createMediaStreamDestination=function(...args){const dest=original.apply(this,args);window.streams.push(dest.stream);return dest}}
const capture=canvas.captureStream.bind(canvas);canvas.captureStream=(...args)=>{const s=capture(...args);window.streams.push(s);return s};
// Test-only local unpitched noise WAV. It is not speech or music. It proves
// uploaded audio is decoded and mixed without using any external audio asset.
function testLocalNoise(seconds){
 const rate=24000,count=Math.round(rate*seconds),out=new ArrayBuffer(44+count*2),d=new DataView(out),str=(off,s)=>[...s].forEach((v,i)=>d.setUint8(off+i,v.charCodeAt(0)));
 str(0,'RIFF');d.setUint32(4,36+count*2,true);str(8,'WAVE');str(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);str(36,'data');d.setUint32(40,count*2,true);
 let seed=5555;for(let i=0;i<count;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;const noise=((seed>>>0)/4294967295)*2-1;d.setInt16(44+i*2,Math.round(noise*2600*Math.min(1,i/100,(count-i)/100)),true)}
 return new File([out],'test-authorized-local-noise.wav',{type:'audio/wav'});
}
document.querySelector('#run').addEventListener('click',async()=>{
 const mode=window.mode;window.status='recording';window.progress=[];window.result=null;window.error=null;
 const vertical=mode==='effects',duration=mode==='silent'||mode==='unconfirmed'||mode==='overlong'?1:2;
 const scale=window.hd?6:1;canvas.width=(vertical?180:320)*scale;canvas.height=(vertical?320:180)*scale;
 const project={scenes:[{duration}]},controller=new AbortController();
 if(mode==='cancel')setTimeout(()=>controller.abort(),450);
 try{
  const result=await recordProject({canvas,project,drawAt:t=>{paint.fillStyle='#191d33';paint.fillRect(0,0,canvas.width,canvas.height);paint.fillStyle='#fcdf96';paint.fillRect(Math.floor((canvas.width-30)*(t/duration)),30,30,50);},audioFile:mode==='mix'?testLocalNoise(.9):mode==='overlong'?testLocalNoise(2):null,enableEffects:mode==='mix'||mode==='effects'||mode==='cancel',silentConfirmed:['silent','cancel'].includes(mode),signal:controller.signal,onProgress:p=>window.progress.push(p)});
  window.result=result;window.status='ready';
 }catch(e){window.error={name:e.name,message:e.message};window.status='error'}
});
window.decode=async()=>{
 const blob=window.result.blob,url=URL.createObjectURL(blob),video=document.createElement('video');video.muted=true;video.playsInline=true;video.src=url;document.body.append(video);
 try{
  await Promise.race([new Promise((resolve,reject)=>{if(video.readyState>=2)resolve();else video.addEventListener('loadeddata',resolve,{once:true});video.addEventListener('error',()=>reject(Error('Video decode failed')),{once:true})}),new Promise((_,r)=>setTimeout(()=>r(Error('Video metadata timed out')),7000))]);
  const dimensions=[video.videoWidth,video.videoHeight];await video.play();
  await new Promise((resolve,reject)=>{const began=performance.now();function tick(){if(video.currentTime>.1)resolve();else if(performance.now()-began>5000)reject(Error('Playback did not advance'));else requestAnimationFrame(tick)}tick()});
  return dimensions;
 }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);video.remove()}
};
</script>`;
(async()=>{
 const module=await readFile('public/universe/anime-studio/export.mjs');const server=createServer((req,res)=>{
  if(req.url==='/universe/anime-studio/export.mjs'){res.writeHead(200,{'content-type':'text/javascript'});res.end(module)}
  else{res.writeHead(200,{'content-type':'text/html'});res.end(HTML)}
 });await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});server.unref();
 const url='http://127.0.0.1:'+server.address().port,dir=await mkdtemp(join(tmpdir(),'anime-export-qa-'));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const page=await browser.newPage({viewport:{width:800,height:760}}),errors=[],external=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:'+url))external.push(r.url())});
  await page.goto(url);await page.waitForFunction(()=>typeof window.decode==='function');await page.bringToFront();await page.evaluate(hd=>window.hd=hd,process.env.ANIME_EXPORT_HD==='1');
  async function run(mode){
   await page.evaluate(m=>window.mode=m,mode);await page.locator('#run').click();await page.waitForFunction(()=>['ready','error'].includes(window.status),{},{timeout:20000});
   return page.evaluate(()=>({status:window.status,error:window.error,progress:window.progress,stopped:window.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))}));
  }
  for(const mode of ['mix','effects','silent']){
   const r=await run(mode);assert.equal(r.status,'ready',JSON.stringify(r.error));assert.equal(r.stopped,true);
   assert.equal(r.progress[0],0);assert.equal(r.progress.at(-1),1);assert.ok(r.progress.every((p,i)=>i===0||p>=r.progress[i-1]));
   const meta=await page.evaluate(()=>({mime:window.result.mime,duration:window.result.duration,size:window.result.blob.size}));
   const dims=await page.evaluate(()=>window.decode());const scale=process.env.ANIME_EXPORT_HD==='1'?6:1;assert.deepEqual(dims,(mode==='effects'?[180,320]:[320,180]).map(v=>v*scale));
   const bytes=await page.evaluate(async()=>[...new Uint8Array(await window.result.blob.arrayBuffer())]);
   const ext=meta.mime.startsWith('video/mp4')?'mp4':'webm',path=join(dir,mode+'.'+ext);await writeFile(path,Buffer.from(bytes));
   const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',path],{encoding:'utf8'}));
   const video=probe.streams.find(s=>s.codec_type==='video'),audio=probe.streams.find(s=>s.codec_type==='audio');
   assert.deepEqual([video.width,video.height],dims);assert.ok(Number(video.nb_read_frames)>=(mode==='silent'?17:30));
   assert.equal(Boolean(audio),mode!=='silent');
   assert.ok(ext==='mp4'?probe.format.format_name.includes('mp4'):probe.format.format_name.includes('webm'));
   const packets=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_packets','-show_entries','packet=pts_time,duration_time','-of','json',path],{encoding:'utf8'})).packets;
   const last=Math.max(...packets.map(p=>Number(p.pts_time)+Number(p.duration_time||0)).filter(Number.isFinite));
   assert.ok(last>=meta.duration-.30&&last<=meta.duration+.35,'actual packet timeline near requested duration');
   execFileSync('ffmpeg',['-v','error','-xerror','-threads','1','-i',path,'-f','null','-']);
   if(audio){const result=require('node:child_process').spawnSync('ffmpeg',['-hide_banner','-i',path,'-vn','-af','volumedetect','-f','null','-'],{encoding:'utf8'});const max=/max_volume:\s*(-?[\d.]+) dB/.exec(result.stderr);assert.ok(max&&Number(max[1])>-50,'effects/upload audio must be non-silent')}
   console.log('PASS',mode,meta.mime,dims.join('x'),video.nb_read_frames,'decoded frames',audio?'real audible local audio track':'explicit silent',meta.size,'bytes, last video timestamp',last.toFixed(3),'s');
  }
  for(const [mode,pattern] of [['unconfirmed',/explicitly confirm silent/],['overlong',/longer than the project/],['cancel',/cancelled/]]){
   const r=await run(mode);assert.equal(r.status,'error');assert.match(r.error.message,pattern);assert.equal(r.stopped,true);assert.notEqual(r.progress.at(-1),1);
   if(mode==='cancel')assert.equal(r.error.name,'AbortError');
   console.log('PASS',mode,'rejected safely without output');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 }finally{await browser.close();server.close();await rm(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
