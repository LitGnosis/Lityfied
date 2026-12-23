/* Lityfied browser-local audio mastering and timed-caption utility.
 * No network, inference, microphone, storage, account or third-party dependency.
 * PCM operations are deterministic, not AI or LUFS/broadcast mastering.
 */
export const LIMITS = Object.freeze({seconds:180, channels:2, sampleRate:48000, minSampleRate:8000, bytes:32*1024*1024, segments:20, captionBytes:100000, cues:1000});
const finite = (n, label) => {if (typeof n !== 'number'||!Number.isFinite(n)) throw Error(label+' must be a finite number.'); return n;};
const within = (n,min,max,label) => {finite(n,label); if(n<min||n>max) throw Error(label+' must be between '+min+' and '+max+'.'); return n;};
export const gainFromDb = db => Math.pow(10, within(db,-96,24,'Gain')/20);
export function validatePCM(pcm) {
  if(!pcm || !Array.isArray(pcm.channels) || !pcm.channels.length || pcm.channels.length>LIMITS.channels) throw Error('Use mono or stereo audio.');
  const sr=within(pcm.sampleRate,LIMITS.minSampleRate,LIMITS.sampleRate,'Sample rate');
  if(!Number.isInteger(sr)) throw Error('Sample rate must be an integer.');
  const n=pcm.channels[0]?.length;
  if (!n|| n>sr*LIMITS.seconds) throw Error('Audio must be between one sample and 180 seconds.');
  for (const channel of pcm.channels) if(!(channel instanceof Float32Array)||channel.length!==n) throw Error('PCM channel lengths must match.');
  return {sampleRate:sr,length:n,duration:n/sr,channels:pcm.channels.length};
}
const sanitized = x => Number.isFinite(x)? x:0;
export function analyzePCM(pcm) {
  const {length,duration,channels,sampleRate}=validatePCM(pcm);
  let peak=0,sum=0,over=0;
  for(const a of pcm.channels) for(const s0 of a){const s=sanitized(s0); peak=Math.max(peak,Math.abs(s)); sum+=s*s; over+=Math.abs(s)>=1?1:0;}
  const rms=Math.sqrt(sum/(length*channels));
  const db=v=>v>0?20*Math.log10(v):-Infinity;
  return {duration,sampleRate,channelCount:channels,length,peak,peakDb:db(peak),rms,rmsDb:db(rms),atOrOverFullScale:over};
}
export function trimPCM(pcm,start=0,end=undefined) {
  const d=validatePCM(pcm); if(end===undefined) end=d.duration;
  within(start,0,d.duration,'Trim start'); within(end,0,d.duration,'Trim end');
  const a=Math.round(start*d.sampleRate), b=Math.min(d.length,Math.round(end*d.sampleRate));
  if(a>=b) throw Error('Trim end must be after trim start.');
  return {sampleRate:d.sampleRate,channels:pcm.channels.map(c=>c.slice(a,b))};
}
function sampleAt(channel,i,sourceRate,destRate) {
  const pos=i*sourceRate/destRate, a=Math.floor(pos);
  if(a>=channel.length)return 0;
  if(a+1>=channel.length)return sanitized(channel[a]);
  const fraction=pos-a;
  return sanitized(channel[a])*(1-fraction)+sanitized(channel[a+1])*fraction;
}
export function mixPCM(main,background=null,{mainDb=0,bgDb=-18,bgOffset=0,loopBackground=false,fadeIn=0,fadeOut=0}={}) {
  const m=validatePCM(main), bg=background?validatePCM(background):null;
  within(bgOffset,0,m.duration,'Background offset'); within(fadeIn,0,m.duration,'Fade in'); within(fadeOut,0,m.duration,'Fade out');
  if(fadeIn+fadeOut>m.duration+1e-9)throw Error('Fade lengths must fit the clip.');
  const mainGain=gainFromDb(mainDb), bgGain=gainFromDb(bgDb);
  const outCount=Math.max(m.channels,bg?.channels||1),offset=Math.round(bgOffset*m.sampleRate);
  const result=Array.from({length:outCount},()=>new Float32Array(m.length));
  for(let c=0;c<outCount;c++){
    const source=main.channels[Math.min(c,m.channels-1)], overlay=bg?background.channels[Math.min(c,bg.channels-1)]:null;
    for(let i=0;i<m.length;i++){
      // Explicit looping only; otherwise pad bed with silence after its end.
      let added=0, j=i-offset;
      if(overlay && j>=0){
        if(loopBackground){const bgFramesAtMainRate=Math.max(1,Math.round(bg.length*m.sampleRate/bg.sampleRate)); j%=bgFramesAtMainRate;}
        added=sampleAt(overlay,j,bg.sampleRate,m.sampleRate)*bgGain;
      }
      let envelope=1;
      if(fadeIn>0) envelope=Math.min(envelope,i/(fadeIn*m.sampleRate));
      if(fadeOut>0) envelope=Math.min(envelope,Math.max(0,(m.length-1-i)/(fadeOut*m.sampleRate)));
      result[c][i]=(sanitized(source[i])*mainGain+added)*envelope;
    }
  }
  return {sampleRate:m.sampleRate,channels:result};
}
export function normalizePCM(pcm,targetDb=-1) {
  within(targetDb,-24,0,'Peak target');
  const stats=analyzePCM(pcm), target=gainFromDb(targetDb), factor=stats.peak>0?target/stats.peak:1;
  return {sampleRate:pcm.sampleRate,channels:pcm.channels.map(c=>Float32Array.from(c,s=>sanitized(s)*factor))};
}
export function encodeWAV(pcm) {
  const d=validatePCM(pcm), size=d.length*d.channels*2, bytes=new ArrayBuffer(44+size), v=new DataView(bytes);
  const tag=(offset,s)=>{for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i));};
  tag(0,'RIFF');v.setUint32(4,36+size,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,d.channels,true);v.setUint32(24,d.sampleRate,true);v.setUint32(28,d.sampleRate*d.channels*2,true);v.setUint16(32,d.channels*2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,size,true);
  let off=44;
  for(let i=0;i<d.length;i++)for(let c=0;c<d.channels;c++){
    const x=Math.max(-1,Math.min(1,sanitized(pcm.channels[c][i])));
    const y=x<0?Math.round(x*32768):Math.round(x*32767);
    v.setInt16(off,y,true);off+=2;
  }
  return bytes;
}
export function segmentRanges(pcm,seconds) {
  const d=validatePCM(pcm);
  within(seconds,0.1,LIMITS.seconds,'Segment length');
  const frames=Math.max(1,Math.round(seconds*d.sampleRate));
  if(Math.ceil(d.length/frames)>LIMITS.segments)throw Error('Segment length creates more than 20 files. Use longer segments.');
  const ranges=[];
  for(let a=0;a<d.length;a+=frames)ranges.push({start:a/d.sampleRate,end:Math.min(d.length,a+frames)/d.sampleRate});
  return ranges;
}
export function parseTimestamp(value) {
  const t=String(value).trim();
  if(/^\d+(?:\.\d{1,3})?$/.test(t))return Number(t);
  const m=t.match(/^(?:(\d{1,3}):)?(\d{2}):(\d{2})([.,])(\d{3})$/);
  if(!m||+m[2]>59||+m[3]>59)throw Error('Use seconds or HH:MM:SS.mmm timestamps: '+t.slice(0,40));
  return Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number(m[5])/1000;
}
export function formatTimestamp(sec,separator='.') {
  within(sec,0,359999.999,'Timestamp');
  const ms=Math.round(sec*1000), pad=(v,n=2)=>String(v).padStart(n,'0');
  return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+separator+pad(ms%1000,3);
}
function plainCaption(s) {
  const cleaned=s.replace(/\u0000/g,'').trim();
  if(!cleaned)throw Error('Each cue needs text.');
  if(cleaned.length>500)throw Error('Caption text is limited to 500 characters per cue.');
  // Do not allow raw timed-text tags, embedded controls, or cue arrow injection.
  if(/[<>]/.test(cleaned)||cleaned.includes('-->')) throw Error('Use plain caption text, without <tags> or timestamp arrows.');
  return cleaned;
}
export function parseCaptions(input) {
  if(typeof input!=='string'||input.length>LIMITS.captionBytes)throw Error('Caption text exceeds 100,000 characters.');
  let text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
  if(!text)throw Error('Paste timestamped caption text.');
  let cues=[];
  if(text.includes('-->')||text.startsWith('WEBVTT')){
    text=text.replace(/^WEBVTT(?:[^\n]*)\n+/,'');
    for(const block of text.split(/\n\s*\n/)){
      const lines=block.trim().split('\n');if(!lines[0])continue;
      if(/^(NOTE|STYLE|REGION)(?:\s|$)/.test(lines[0])) throw Error('Only plain timed cues are supported; remove NOTE, STYLE or REGION blocks.');
      const index=lines.findIndex(l=>l.includes('-->'));
      if(index<0||index>1) throw Error('Invalid timed caption block.');
      const parts=lines[index].match(/^\s*(\S+)\s+-->\s+(\S+)\s*$/);
      if(!parts) throw Error('Remove unsupported cue formatting or settings.');
      cues.push({start:parseTimestamp(parts[1]),end:parseTimestamp(parts[2]),text:plainCaption(lines.slice(index+1).join('\n'))});
    }
  }else{
    for(const row of text.split('\n')){
      if(!row.trim())continue;
      const parts=row.split('\t');
      if(parts.length<3) throw Error('Each row must be start TAB end TAB caption, or standard SRT/VTT.');
      cues.push({start:parseTimestamp(parts.shift()),end:parseTimestamp(parts.shift()),text:plainCaption(parts.join(' '))});
    }
  }
  if(!cues.length||cues.length>LIMITS.cues)throw Error('Use 1–1,000 caption cues.');
  let previous=0;
  for(const c of cues){
    within(c.start,0,359999.999,'Cue start');within(c.end,0,359999.999,'Cue end');
    if(Math.round(c.end*1000)<=Math.round(c.start*1000)) throw Error('Cue end must follow cue start by at least one millisecond.');
    if(c.start<previous-1e-9)throw Error('Cues must be chronological and must not overlap.');
    previous=c.end;
  }
  return cues;
}
export function serializeCaptions(cues,format='vtt') {
  if(format!=='srt'&&format!=='vtt')throw Error('Use SRT or VTT.');
  const sep=format==='srt'?',':'.';
  const blocks=cues.map((c,i)=>(format==='srt'?(i+1)+'\n':'')+formatTimestamp(c.start,sep)+' --> '+formatTimestamp(c.end,sep)+'\n'+plainCaption(c.text));
  return (format==='vtt'?'WEBVTT\n\n':'')+blocks.join('\n\n')+'\n';
}
async function probeDuration(file) {
  if(!file||file.size<1||file.size>LIMITS.bytes)throw Error('Choose a local audio file up to 32 MiB.');
  const url=URL.createObjectURL(file), audio=document.createElement('audio');
  audio.preload='metadata';audio.src=url;
  let timer;
  try {
    return await new Promise((resolve,reject)=>{
      const done=()=>{if(!Number.isFinite(audio.duration)||audio.duration<=0||audio.duration>LIMITS.seconds+0.01)reject(Error('Use a supported audio file no longer than 180 seconds.'));else resolve(audio.duration);};
      if(audio.readyState>=1){done();return;}
      audio.addEventListener('loadedmetadata',done,{once:true});
      audio.addEventListener('error',()=>reject(Error('This browser cannot read the selected audio. Try a PCM WAV file.')),{once:true});
      timer=setTimeout(()=>reject(Error('Timed out reading local audio metadata. Try a PCM WAV file.')),8000);
    });
  } finally {clearTimeout(timer);audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);}
}
async function decodeLocal(file,ctx) {
  await probeDuration(file);
  let decoded;
  try {decoded=await ctx.decodeAudioData(await file.arrayBuffer());}catch{throw Error('Unable to decode this audio file in your browser. Try a PCM WAV file.');}
  if(decoded.numberOfChannels>LIMITS.channels)throw Error('Use mono or stereo audio.');
  const pcm={sampleRate:decoded.sampleRate,channels:Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i))};
  validatePCM(pcm);return pcm;
}
export function initAudio(root) {
  if(!root||typeof root.replaceChildren!=='function')throw Error('A valid audio tool container is required.');
  // Static template only; filenames, captions, status, and errors never become HTML.
  root.innerHTML=`<section class="ai-panel audio-local" aria-labelledby="local-audio-title">
  <h2 id="local-audio-title">Audio workshop</h2>
  <p>Trim, balance, mix and export local audio. Peak normalization and RMS measurements are not loudness certification. Audio stays in this browser; no model or online voice service is used.</p>
  <p>Mono/stereo, up to 3 minutes and 32 MiB per file. Browser-supported decoding; WAV master export.</p>
  <label>Main voice or music <input data-audio="main" type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac"></label>
  <label>Optional background track <input data-audio="bg" type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac"></label>
  <div class="ai-grid">
    <label>Trim start (seconds)<input data-audio="start" type="number" min="0" max="180" step="0.001" value="0"></label>
    <label>Trim end (seconds; blank = full)<input data-audio="end" type="number" min="0.001" max="180" step="0.001"></label>
    <label>Main gain (dB)<input data-audio="main-db" type="number" min="-96" max="24" step="1" value="0"></label>
    <label>Background gain (dB)<input data-audio="bg-db" type="number" min="-96" max="24" step="1" value="-18"></label>
    <label>Background start offset (seconds)<input data-audio="offset" type="number" min="0" max="180" step="0.01" value="0"></label>
    <label><input data-audio="loop" type="checkbox"> Loop background if shorter</label>
    <label>Fade in (seconds)<input data-audio="fade-in" type="number" min="0" max="180" step="0.01" value="0"></label>
    <label>Fade out (seconds)<input data-audio="fade-out" type="number" min="0" max="180" step="0.01" value="0"></label>
    <label>Peak normalize to (dBFS)<select data-audio="target"><option value="-1">-1 (recommended)</option><option value="-3">-3</option><option value="-6">-6</option><option value="-12">-12</option></select></label>
    <label>Split each (seconds; blank = single master)<input data-audio="split" type="number" min="0.1" max="180" step="0.1"></label>
  </div>
  <button type="button" data-audio="render">Render WAV</button> <button type="button" data-audio="clear">Clear audio</button>
  <p data-audio="status" role="status" aria-live="polite">Awaiting local file.</p>
  <audio data-audio="preview" controls preload="metadata" hidden></audio>
  <p><a data-audio="download" download="lityfied-master.wav" hidden>Download 16-bit PCM WAV master</a></p>
  <div data-audio="segments" aria-live="polite"></div>
  </section>
  <section class="ai-panel caption-local" aria-labelledby="local-caption-title">
   <h2 id="local-caption-title">Caption formatter &amp; export</h2>
   <p>Paste manually timed plain text (start TAB end TAB caption), SRT or WebVTT. This converts and validates timing; it does not automatically transcribe or translate.</p>
   <label>Timed caption text<textarea data-audio="caption" rows="7" maxlength="100000" placeholder="0.000 [TAB] 2.500 [TAB] A new beginning."></textarea></label>
   <button type="button" data-audio="caption-srt">Validate &amp; download SRT</button> <button type="button" data-audio="caption-vtt">Validate &amp; download VTT</button>
   <p data-audio="caption-status" role="status" aria-live="polite">No captions loaded.</p>
  </section>`;
  const q=k=>root.querySelector('[data-audio="'+k+'"]');
  let masterUrl=null, master=null, busy=false;
  const pendingUrls=new Set();
  const releaseUrl=url=>{URL.revokeObjectURL(url);pendingUrls.delete(url);};
  function resetOutput(){
    q('preview').pause();q('preview').removeAttribute('src');q('preview').load();q('preview').hidden=true;
    q('download').removeAttribute('href');q('download').hidden=true;q('segments').replaceChildren();
    if(masterUrl){URL.revokeObjectURL(masterUrl);masterUrl=null;}
    master=null;
  }
  function download(bytes,type,name){
    const blob=bytes instanceof Blob?bytes:new Blob([bytes],{type});
    const url=URL.createObjectURL(blob);pendingUrls.add(url);
    const a=document.createElement('a');a.href=url;a.download=name;a.hidden=true;root.append(a);a.click();a.remove();
    setTimeout(()=>releaseUrl(url),60000);
  }
  const num=(key,blank=false)=>{
    const v=q(key).value.trim();if(!v&&blank)return undefined;if(!v)throw Error('Enter a value for '+key+'.');return finite(Number(v),key);
  };
  const dbDisplay=v=>v===-Infinity?'silent':v.toFixed(2)+' dBFS';
  q('render').addEventListener('click',async()=>{
    if(busy)return;
    resetOutput();
    const file=q('main').files?.[0], bgFile=q('bg').files?.[0];
    if(!file){q('status').textContent='Choose a main audio file first.';return;}
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC){q('status').textContent='Audio decoding is unavailable. Try a current desktop or mobile browser.';return;}
    busy=true;q('render').disabled=true;q('clear').disabled=true;
    q('status').textContent='Decoding local audio and rendering…';
    let ctx;
    try {
      const options={start:num('start'),end:num('end',true),mainDb:num('main-db'),bgDb:num('bg-db'),bgOffset:num('offset'),loopBackground:q('loop').checked,fadeIn:num('fade-in'),fadeOut:num('fade-out'),target:num('target'),split:num('split',true)};
      try{ctx=new AC({sampleRate:44100});}catch{ctx=new AC();}
      const main=await decodeLocal(file,ctx), bed=bgFile?await decodeLocal(bgFile,ctx):null;
      const trimmed=trimPCM(main,options.start,options.end);
      const mixed=mixPCM(trimmed,bed,options), before=analyzePCM(mixed);
      master=normalizePCM(mixed,options.target);
      const stats=analyzePCM(master);
      const ranges=options.split===undefined?[]:segmentRanges(master,options.split);
      masterUrl=URL.createObjectURL(new Blob([encodeWAV(master)],{type:'audio/wav'}));
      q('preview').src=masterUrl;q('preview').hidden=false;q('download').href=masterUrl;q('download').hidden=false;
      for(const [i,r] of ranges.entries()){
        const button=document.createElement('button');button.type='button';button.textContent='Download segment '+(i+1)+' · '+r.start.toFixed(2)+'–'+r.end.toFixed(2)+' sec';
        button.addEventListener('click',()=>{if(!master)return;try{download(encodeWAV(trimPCM(master,r.start,r.end)),'audio/wav','lityfied-segment-'+String(i+1).padStart(2,'0')+'.wav');}catch(e){q('status').textContent=String(e.message||e);}});
        q('segments').append(button,document.createTextNode(' '));
      }
      q('status').textContent='Master ready: '+stats.duration.toFixed(2)+'s · '+stats.sampleRate+' Hz · '+stats.channelCount+' channel(s) · peak '+dbDisplay(stats.peakDb)+' · RMS '+dbDisplay(stats.rmsDb)+' · '+stats.atOrOverFullScale+' full-scale samples. Before normalization, '+before.atOrOverFullScale+' sample(s) were at/over full scale.'+(stats.peak===0?' Source is silent.':'');
    } catch(e){resetOutput();q('status').textContent='Could not render: '+String(e.message||e);}
    finally {if(ctx)await ctx.close().catch(()=>{});busy=false;q('render').disabled=false;q('clear').disabled=false;}
  });
  q('clear').addEventListener('click',()=>{if(busy)return;resetOutput();q('main').value='';q('bg').value='';q('status').textContent='Local audio cleared.';});
  for(const fmt of ['srt','vtt'])q('caption-'+fmt).addEventListener('click',()=>{
    try{
      const cues=parseCaptions(q('caption').value);
      if(master&&cues.at(-1).end>validatePCM(master).duration+0.001)throw Error('The final cue extends beyond the current audio master.');
      download(serializeCaptions(cues,fmt),fmt==='vtt'?'text/vtt;charset=utf-8':'application/x-subrip;charset=utf-8','lityfied-captions.'+fmt);
      q('caption-status').textContent='Validated '+cues.length+' timed cue(s); '+fmt.toUpperCase()+' download requested.';
    }catch(e){q('caption-status').textContent=String(e.message||e);}
  });
  return ()=>{resetOutput();for(const url of pendingUrls)URL.revokeObjectURL(url);pendingUrls.clear();root.replaceChildren();};
}
