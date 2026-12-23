/* Lityfied deterministic browser-local instrumental jingle composer.
 * Original synthesized tones, no samples, model, microphone, network, storage,
 * watermark, accounts, or third-party code. Not generative AI. */
import { analyzePCM, encodeWAV } from './audio.js';
export const JINGLE_KEYS=Object.freeze(['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B']);
export const JINGLE_MOODS=Object.freeze({
  uplift:{label:'Warm uplift',tempo:108,chords:[[0,4,7,11],[7,11,14,17],[9,12,16,19],[5,9,12,16]],scale:[0,2,4,5,7,9,11],vel:.18,drums:true},
  calm:{label:'Dreamy calm',tempo:78,chords:[[0,4,7,11],[9,12,16,19],[5,9,12,16],[7,11,14,17]],scale:[0,2,4,5,7,9,11],vel:.15,drums:false},
  focus:{label:'Cinematic focus',tempo:94,chords:[[0,3,7,10],[8,12,15,19],[3,7,10,14],[10,14,17,21]],scale:[0,2,3,5,7,8,10],vel:.16,drums:true}
});
const SR=24000, TAU=Math.PI*2;
function scalar(n,lo,hi,what){if(!Number.isInteger(n)||n<lo||n>hi)throw Error(what+' must be an integer from '+lo+' to '+hi+'.');return n;}
function midi(n){return 440*Math.pow(2,(n-69)/12);}
function rnd(seed){let x=seed>>>0;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
function envelope(t,len,atk,rel){return Math.max(0,Math.min(1,t/atk,(len-t)/rel));}
export function composeJingle({mood='uplift',bpm=108,key='C',seconds=15,variation=1}={}){
  if(!Object.hasOwn(JINGLE_MOODS,mood))throw Error('Choose one of the three original moods.');
  const cfg=JINGLE_MOODS[mood],keyIndex=JINGLE_KEYS.indexOf(key);
  if(keyIndex<0)throw Error('Choose a supported musical key.');
  scalar(bpm,60,144,'Tempo');scalar(variation,1,8,'Variation');
  if(seconds!==15&&seconds!==30)throw Error('Choose 15 or 30 seconds.');
  const n=seconds*SR,L=new Float32Array(n),R=new Float32Array(n),beat=60/bpm;
  // Keep lower transpositions in an even register, avoiding excessively bright or muddy voices.
  const root=keyIndex>6?48+keyIndex-12:48+keyIndex;
  const seed=0x9e3779b9^(keyIndex*32407)^(variation*827)^(bpm*149)^(mood==='focus'?0x89ac:mood==='calm'?0x8dd1:0x157e);
  const rand=rnd(seed);
  function note(when,len,pitch,gain,pan,kind){
    const a=Math.round(when*SR),b=Math.min(n,a+Math.round(len*SR));if(a>=n||len<=0)return;
    const f=midi(pitch),left=Math.sqrt((1-pan)*.5),right=Math.sqrt((1+pan)*.5);
    const attack=kind==='pad'?.18:kind==='bass'?.025:.012;
    const release=kind==='pad'?.28:kind==='bass'?.10:.065;
    for(let i=Math.max(0,a);i<b;i++){
      const t=(i-a)/SR,w=TAU*f*t,env=envelope(t,len,attack,release);let y;
      if(kind==='pad'){y=(.83*Math.sin(w+.045*Math.sin(TAU*.27*t))+.13*Math.sin(2*w)+.04*Math.sin(3*w))*.77;}
      else if(kind==='bass'){y=.84*Math.sin(w)+.10*Math.sin(2*w);}
      else {const bright=Math.exp(-t*7);y=(.84*Math.sin(w)+.11*bright*Math.sin(w*2)+.045*bright*Math.sin(w*3.002))*Math.exp(-t*2.25);}
      y*=gain*env;L[i]+=y*left;R[i]+=y*right;
    }
  }
  function drum(when,gain,kind){
    const a=Math.round(when*SR),length=kind==='kick'?.19:.052,b=Math.min(n,a+Math.round(length*SR));let prior=0;
    for(let i=a;i<b;i++){
      const t=(i-a)/SR;let y;
      if(kind==='kick')y=Math.sin(TAU*(48*t+27*(1-Math.exp(-t*27))/27))*Math.exp(-t*24);
      else{const noise=rand()*2-1;prior=.70*prior+.30*noise;y=(noise-prior)*Math.exp(-t*105)*.26;}
      y*=gain*envelope(t,length,.002,.01);L[i]+=y*.7;R[i]+=y*.7;
    }
  }
  // Keep the final tonic distinct: a gentle resolving mark, not a cutoff in the loop.
  const finish=seconds-Math.min(1.25,beat*2);let bar=0;
  const motif=[0,2,4,2,1,2,0,1];
  while(bar*4*beat<finish){
    const t0=bar*4*beat,span=Math.min(4*beat,finish-t0);
    const chord=cfg.chords[bar%cfg.chords.length];
    for(let j=0;j<chord.length;j++){
      const c=chord[j],pit=root+12+c-(c>11?12:0);
      note(t0,span+.12,pit,cfg.vel*.20,[-.65,-.22,.24,.66][j],'pad');
    }
    for(let k=0;k<4;k++){
      const at=t0+k*beat;if(at>=finish-.1)break;
      if(k===0||k===2)note(at,Math.min(beat*1.48,finish-at),root-12+chord[0],cfg.vel*.62,0,'bass');
      const shift=(variation-1)%4;
      const index=(motif[(bar*2+k+shift)%motif.length]+(variation>=5?1:0))%4;
      const p=root+24+chord[index]-(chord[index]>11?12:0);
      const velocity=cfg.vel*(k===0?.82:.62)*(.93+rand()*.12);
      if(mood!=='calm'||k!==1)note(at+beat*.045,Math.min(beat*.88,finish-at),p,velocity,k%2?-.30:.30,'pluck');
      if(cfg.drums){if(k===0||k===2)drum(at,.12,'kick');if(k===1||k===3)drum(at,.075,'tick');}
    }
    bar++;
  }
  const endChord=cfg.chords[0];
  for(let j=0;j<3;j++)note(finish+Math.min(.18,j*.07),seconds-finish,root+12+endChord[j],cfg.vel*.36,[-.44,0,.44][j],'pad');
  note(finish+.07,Math.max(.25,seconds-finish-.08),root+24,cfg.vel*.77,0,'pluck');
  note(finish,seconds-finish,root-12,cfg.vel*.35,0,'bass');
  // Fixed finite headroom; normalize only down/up within conservative bounds to
  // maintain moderate level. Smooth ends eliminate clicks in standalone exports.
  let peak=0;
  for(let i=0;i<n;i++){const f=Math.min(1,i/(SR*.035),(n-1-i)/(SR*.20));L[i]*=f;R[i]*=f;peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));}
  const gain=Math.min(2.2,.72/Math.max(.001,peak));
  for(let i=0;i<n;i++){L[i]*=gain;R[i]*=gain;}
  return {sampleRate:SR,channels:[L,R]};
}
export function makeJingleWAV(options){return encodeWAV(composeJingle(options));}
export function initJingle(root){
  if(!root||typeof root.replaceChildren!=='function')throw Error('A valid jingle tool container is required.');
  root.innerHTML=`<section class="ai-panel" aria-labelledby="local-jingle-heading">
  <h2 id="local-jingle-heading">Jingle composer</h2>
  <p>Create a 15- or 30-second instrumental bed with original synthesized tones. This is a deterministic local composer, not AI songwriting, voice generation or a music marketplace. No uploads, watermark or external music samples.</p>
  <div class="ai-grid">
  <label>Mood <select data-input="mood"><option value="uplift">Warm uplift</option><option value="calm">Dreamy calm</option><option value="focus">Cinematic focus</option></select></label>
  <label>Tempo (BPM) <input data-input="bpm" type="number" min="60" max="144" step="1" value="108"></label>
  <label>Musical key <select data-input="key">${JINGLE_KEYS.map(k=>`<option>${k}</option>`).join('')}</select></label>
  <label>Duration <select data-input="seconds"><option value="15">15 seconds</option><option value="30">30 seconds</option></select></label>
  <label>Variation <select data-input="variation">${Array.from({length:8},(_,i)=>`<option>${i+1}</option>`).join('')}</select></label>
  </div><div class="ai-actions"><button type="button" data-generate>Compose</button><button type="button" data-download disabled>Download WAV</button><button type="button" data-reset>Clear preview</button></div>
  <audio controls preload="metadata" aria-label="Jingle preview" class="jingle-preview" hidden></audio>
  <p data-status role="status" aria-live="polite">Choose your mood and settings, then compose. The selected track remains in this browser.</p>
  <small>Original instrumental synthesis • PCM 16-bit stereo • 24 kHz • use as a backing track; no vocal or lyric generation. Review the output for suitability before commercial use.</small>
  </section>`;
  const get=n=>root.querySelector(`[data-input="${n}"]`),button=root.querySelector('[data-generate]'),download=root.querySelector('[data-download]'),player=root.querySelector('audio'),status=root.querySelector('[data-status]');
  let objURL=null,filename='',busy=false;
  function discard(){if(objURL){player.pause();player.removeAttribute('src');player.load();URL.revokeObjectURL(objURL);objURL=null;}player.hidden=true;download.disabled=true;}
  get('mood').addEventListener('change',()=>{get('bpm').value=JINGLE_MOODS[get('mood').value].tempo;});
  for(const el of root.querySelectorAll('[data-input]'))el.addEventListener('change',()=>{discard();status.textContent='Settings changed. Compose to preview or download this version.';});
  button.addEventListener('click',async()=>{
    if(busy)return;busy=true;discard();button.disabled=true;status.textContent='Composing locally…';
    try{
      await new Promise(resolve=>setTimeout(resolve,20));
      const options={mood:get('mood').value,bpm:Number(get('bpm').value),key:get('key').value,seconds:Number(get('seconds').value),variation:Number(get('variation').value)};
      const pcm=composeJingle(options),inspect=analyzePCM(pcm);
      if(inspect.peak>=1||inspect.peak<=0||inspect.atOrOverFullScale)throw Error('Audio failed the peak safety check.');
      objURL=URL.createObjectURL(new Blob([encodeWAV(pcm)],{type:'audio/wav'}));
      filename=`lityfied-jingle-${options.mood}-${options.bpm}bpm-${options.seconds}s-v${options.variation}.wav`;
      player.src=objURL;player.hidden=false;download.disabled=false;
      status.textContent=`Ready: ${inspect.duration.toFixed(0)} seconds · stereo PCM · peak ${inspect.peakDb.toFixed(1)} dBFS. Press play or download.`;
    }catch(error){discard();status.textContent=error instanceof Error?error.message:'Unable to compose. Try again.';}
    finally{busy=false;button.disabled=false;}
  });
  download.addEventListener('click',()=>{if(!objURL)return;const link=document.createElement('a');link.href=objURL;link.download=filename;root.append(link);link.click();link.remove();});
  root.querySelector('[data-reset]').addEventListener('click',()=>{discard();status.textContent='Preview cleared. Compose a new instrumental when ready.';});
  const panel=root.closest('[data-panel]')||root;
  const onMediaPlay=event=>{const active=event.target;if(!(active instanceof HTMLMediaElement))return;if(active===player){for(const other of panel.querySelectorAll('audio,video'))if(other!==player&&!other.paused)other.pause();}else if(!player.paused)player.pause();};
  panel.addEventListener('play',onMediaPlay,true);
  const watch=new MutationObserver(()=>{if(panel.hidden&&!player.paused)player.pause();});watch.observe(panel,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('pagehide',()=>{discard();watch.disconnect();panel.removeEventListener('play',onMediaPlay,true);},{once:true});
}
