import {encodeWAV,normalizePCM,serializeCaptions,parseCaptions,analyzePCM} from './audio.js';
import {AUDIO_MODELS} from './neural-audio-manifest.js';
const MB=1024*1024;
export function captionsFromASR(chunks,duration){
 if(!Array.isArray(chunks)||!Number.isFinite(duration)||duration<=0)return [];
 const out=[];let last=0;
 for(const [i,c] of chunks.entries()){
  const t=c.timestamp,start=t?.[0],rawEnd=t?.[1],end=rawEnd===null && i===chunks.length-1?null:rawEnd;
  // No invented timecodes: omit caption exports if the model omits a boundary,
  // provides overlap or overshoots audio. Only subframe (<=20ms) end clamp allowed.
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<last-1e-6||end<=start||end>duration+.02||start<0)return [];
  const text=String(c.text||'').trim();if(!text||/[<>]/.test(text)||text.includes('-->'))return [];
  out.push({start,end:Math.min(duration,end),text});last=Math.min(duration,end);
 }
 try{return out.length?parseCaptions(serializeCaptions(out,'vtt')):[];}catch{return [];}
}
async function audio16k(file) {
 if(!file||file.size<=0||file.size>20*MB)throw Error('Choose a local audio file up to 20 MiB.');
 const url=URL.createObjectURL(file),probe=document.createElement('audio');probe.preload='metadata';probe.src=url;
 let timer;try{
  await new Promise((ok,fail)=>{const read=()=>Number.isFinite(probe.duration)&&probe.duration>=.1&&probe.duration<=60.005?ok():fail(Error('Use local audio lasting 0.1–60 seconds.'));if(probe.readyState>=1)return read();probe.addEventListener('loadedmetadata',read,{once:true});probe.addEventListener('error',()=>fail(Error('Unsupported audio format. Try PCM WAV.')),{once:true});timer=setTimeout(()=>fail(Error('Could not read audio metadata.')),8000);});
 }finally{clearTimeout(timer);probe.removeAttribute('src');probe.load();URL.revokeObjectURL(url);}
 const AC=window.AudioContext||window.webkitAudioContext;
 if(!AC)throw Error('Audio decoding is unavailable in this browser.');
 let ac;
 try{
  try{ac=new AC({sampleRate:16000});}catch{ac=new AC();}
  const decoded=await ac.decodeAudioData(await file.arrayBuffer());
  if(decoded.duration<.1||decoded.duration>60.005||decoded.numberOfChannels<1||decoded.numberOfChannels>2)throw Error('Use mono/stereo audio lasting 0.1–60 seconds.');
  const count=Math.min(16000*60,Math.round(decoded.length*16000/decoded.sampleRate)),a=decoded.getChannelData(0),b=decoded.numberOfChannels===2?decoded.getChannelData(1):null;
  return Float32Array.from({length:count},(_,i)=>{
    const p=i*decoded.sampleRate/16000,j=Math.min(a.length-1,Math.floor(p)),k=Math.min(a.length-1,j+1),f=p-j;
    const sa=(a[j]*(1-f)+a[k]*f),sb=b?(b[j]*(1-f)+b[k]*f):sa;return (sa+sb)/2;
  });
 }finally{if(ac)await ac.close().catch(()=>{});}
}
export function initNeuralAudio(root){
 if(!root||typeof root.replaceChildren!=='function')throw Error('A neural audio tool container is required.');
 root.innerHTML=`<section class="ai-panel neural-audio" aria-labelledby="neural-audio-title">
  <h2 id="neural-audio-title">Local neural speech tools · English evaluation</h2>
  <p>Run private neural narration or English transcription on your own device. Your script, recording and outputs stay in this tab's memory. There is no hosted inference, voice cloning, subscription, upload or paid API. Outputs must be reviewed for accuracy, pronunciation and rights.</p>
  <p>First obtain an exact, uncompressed model ZIP from the public source instructions below. Select it locally; every required file is SHA-256 checked before the model loads. Runtime comes from this site only. Large weights are never sent to Lityfied. Desktop recommended; long initialization and memory limits may prevent mobile inference.</p>
  <label>Choose one model<select data-neural="mode"><option value="kokoro">Neural narration · English · ~97 MB pack</option><option value="whisper">Neural transcription · English · ~43 MB pack</option></select></label>
  <label>Verified model ZIP<input type="file" accept=".zip,application/zip" data-neural="pack"></label>
  <button type="button" data-neural="load">Verify &amp; load model</button> <button type="button" data-neural="reset">Unload model / clear results</button>
  <p data-neural="status" role="status" aria-live="polite">No model loaded. Inference controls are unavailable until the exact pack is verified.</p>
  <div data-neural="tts">
   <label>English narration or manual IPA (up to 400 characters)<textarea rows="4" maxlength="400" data-neural="text" placeholder="Stay lit. Every journey begins with a choice."></textarea></label>
   <label><input type="checkbox" data-neural="ipa"> Use manual IPA input</label>
   <p>Dictionary-based English pronunciation. Spell numbers out. Unknown names and symbols must be rewritten or entered as approved phonemes; no approximation is presented as certain.</p>
   <label>Generic synthetic voice<select data-neural="voice"><option value="am_michael">Michael · Generic American English</option><option value="af_heart">Heart · Generic American English</option></select></label>
   <label>Speed (0.75–1.25)<input type="number" data-neural="speed" value="1" min=".75" max="1.25" step=".05"></label>
   <button type="button" data-neural="generate" disabled>Generate local narration</button>
   <p data-neural="ttsstats" aria-live="polite"></p><audio data-neural="preview" controls preload="metadata" hidden></audio>
   <p><a data-neural="wav" download="lityfied-kokoro-narration.wav" hidden>Download locally generated WAV</a></p>
  </div>
  <div data-neural="asr" hidden>
   <label>English speech recording (0.1–60 seconds, up to 20 MiB)<input type="file" accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac" data-neural="recording"></label>
   <button type="button" data-neural="transcribe" disabled>Transcribe recording</button>
   <label>Machine transcript — review every line<textarea data-neural="transcript" rows="5" readonly></textarea></label>
   <button type="button" data-neural="save-text" disabled>Download transcript</button>
   <button type="button" data-neural="save-srt" disabled>Download model-timed SRT</button>
   <button type="button" data-neural="save-vtt" disabled>Download model-timed VTT</button>
   <p data-neural="captionstatus" aria-live="polite"></p>
  </div>
  <details><summary>Model sourcing, integrity and licenses</summary><p>Use the specific verified-pack instructions. Files must be in the specified ZIP_STORED layout with exact pinned weights, not a different or compressed archive. This interface intentionally refuses unapproved model weights.</p><p><a href="/ai-studio/neural-audio-packs.html">Model pack instructions</a> · <a href="https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231" target="_blank" rel="noopener noreferrer">Kokoro (Apache-2.0)</a> · <a href="https://huggingface.co/Xenova/whisper-tiny.en/tree/79fb389fc764e7c395bd330e9531d9d32ada7049" target="_blank" rel="noopener noreferrer">Whisper ONNX (Apache-2.0; OpenAI base MIT)</a> · <a href="https://github.com/cmusphinx/cmudict/tree/74790861f652b15e4ac49015a90074ad62a27690" target="_blank" rel="noopener noreferrer">CMUdict (BSD-style)</a>. No eSpeak GPL code is distributed by this tool.</p></details></section>`;
 const q=k=>root.querySelector('[data-neural="'+k+'"]');
 let worker=null,ready=false,busy=false,preview=null,cues=[], timer=null, token=0;
 const urls=new Set();
 const setStatus=text=>q('status').textContent=text;
 const clearResults=()=>{
  if(preview)URL.revokeObjectURL(preview);preview=null;
  q('preview').pause();q('preview').removeAttribute('src');q('preview').load();q('preview').hidden=true;q('wav').hidden=true;q('wav').removeAttribute('href');q('ttsstats').textContent='';
  q('transcript').value='';q('captionstatus').textContent='';cues=[];
  for(const name of ['save-text','save-vtt','save-srt'])q(name).disabled=true;
 };
 const update=()=>{
  const mode=q('mode').value;
  q('tts').hidden=mode!=='kokoro';q('asr').hidden=mode!=='whisper';
  q('mode').disabled=busy;q('pack').disabled=busy;q('load').disabled=busy;
  q('generate').disabled=!ready||busy||mode!=='kokoro';q('transcribe').disabled=!ready||busy||mode!=='whisper';
 };
 function unload(){
  token++;clearTimeout(timer);if(worker)worker.terminate();worker=null;ready=false;busy=false;clearResults();update();
 }
 window.addEventListener('lityfied:local-model-start',event=>{if(event.detail!=='audio'&&worker){unload();setStatus('Model unloaded and results cleared to conserve memory. Download results before starting another model.');}});
 function timed(){clearTimeout(timer);timer=setTimeout(()=>{unload();setStatus('This device did not finish within five minutes. Try a shorter clip or a more capable browser.');},300000);}
 function download(s,type,name){
  const url=URL.createObjectURL(new Blob([s],{type}));urls.add(url);
  const a=document.createElement('a');a.href=url;a.download=name;root.append(a);a.click();a.remove();
  setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},60000);
 }
 q('mode').addEventListener('change',()=>{unload();q('pack').value='';setStatus('Select the exact model ZIP for '+q('mode').value+'.');});
 q('reset').addEventListener('click',()=>{unload();q('pack').value='';q('recording').value='';q('text').value='';setStatus('Model unloaded and local results cleared.');});
 q('load').addEventListener('click',()=>{
   if(busy)return;const chosen=q('mode').value,file=q('pack').files[0];if(!file){setStatus('Choose the verified '+chosen+' ZIP pack first.');return;}
   if(!window.Worker||!window.WebAssembly||!window.crypto?.subtle){setStatus('This browser cannot verify and run local WASM models. Use a current secure browser.');return;}
   unload();window.dispatchEvent(new CustomEvent('lityfied:local-model-start',{detail:'audio'}));busy=true;update();timed();setStatus('Checking the local model pack. Large files may take a minute.');
   try{
    worker=new Worker(new URL('./neural-audio-worker.js',import.meta.url),{type:'module'});const active=token;
    worker.onmessage=({data})=>{
     if(active!==token)return;
     if(data.type==='status'){setStatus(String(data.text));return;}
     clearTimeout(timer);busy=false;
     if(data.type==='ready'){ready=true;setStatus('Verified '+data.mode+' model loaded. All inference will be local.');update();return;}
     if(data.type==='error'){if(!ready)unload();setStatus('Local inference stopped: '+data.text);update();return;}
     try{
       clearResults();
       if(data.type==='tts'){
        const pcm=normalizePCM({sampleRate:data.rate,channels:[data.samples]},-1),analysis=analyzePCM(pcm);
        preview=URL.createObjectURL(new Blob([encodeWAV(pcm)],{type:'audio/wav'}));q('preview').src=preview;q('preview').hidden=false;q('wav').href=preview;q('wav').hidden=false;
        q('ttsstats').textContent='Synthetic neural narration · '+analysis.duration.toFixed(2)+' sec · '+analysis.sampleRate+' Hz · peak normalized to -1 dBFS. Listen and check pronunciation before use.';
        setStatus('Kokoro completed real local synthesis.');
       }else if(data.type==='asr'){
        q('transcript').value=String(data.text);q('save-text').disabled=false;cues=captionsFromASR(data.chunks,data.duration);
        q('save-srt').disabled=!cues.length;q('save-vtt').disabled=!cues.length;
        q('captionstatus').textContent=cues.length?cues.length+' model-timed cue(s) available; timing and text need human review.':'No valid complete model timecodes; transcript only. Time captions manually if needed.';
        setStatus('Whisper completed real local transcription.');
       }
     }catch(e){setStatus('Output validation failed: '+String(e.message||e));clearResults();}
     update();
    };
    worker.onerror=()=>{if(active!==token)return;unload();setStatus('Local worker failed. No hosted fallback was attempted. Check that the approved runtime is available and your device has enough memory.');};
    worker.postMessage({type:'load',mode:chosen,file});
   }catch(e){unload();setStatus('Could not create a secure local model worker.');}
 });
 q('generate').addEventListener('click',()=>{
   if(!ready||busy||!worker)return;const text=q('text').value.trim(),speed=Number(q('speed').value);if(!text||text.length>400||!Number.isFinite(speed)||speed<.75||speed>1.25){setStatus('Enter 1–400 characters and a speed of 0.75–1.25.');return;}
   clearResults();busy=true;update();timed();worker.postMessage({type:'tts',text,speed,voice:q('voice').value,manual:q('ipa').checked});
 });
 q('transcribe').addEventListener('click',async()=>{
  if(!ready||busy||!worker)return;clearResults();busy=true;update();const active=token;timed();setStatus('Decoding the local audio recording…');
  try{const samples=await audio16k(q('recording').files[0]);if(active===token&&worker)worker.postMessage({type:'asr',samples},[samples.buffer]);}catch(e){if(active===token){clearTimeout(timer);busy=false;update();setStatus(String(e.message||e));}}
 });
 q('save-text').addEventListener('click',()=>{if(q('transcript').value)download(q('transcript').value,'text/plain;charset=utf-8','lityfied-whisper-transcript.txt');});
 for(const fmt of ['srt','vtt'])q('save-'+fmt).addEventListener('click',()=>{if(cues.length)download(serializeCaptions(cues,fmt),fmt==='vtt'?'text/vtt;charset=utf-8':'application/x-subrip;charset=utf-8','lityfied-whisper-captions.'+fmt);});
 update();return ()=>{unload();for(const url of urls)URL.revokeObjectURL(url);urls.clear();root.replaceChildren();};
}
