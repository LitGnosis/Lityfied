/* Original local procedural foley and bounded PCM inspection for Lityfied Cut.
 * No AI, samples, network, microphone, storage or third-party dependency.
 * Beat markers are estimates from energy changes, not musical ground truth. */
import { encodeWAV } from '../../ai-studio/audio.js';
export const CUT_SFX_TYPES=Object.freeze({
  whoosh:Object.freeze({label:'Air whoosh',seconds:.8}),
  pop:Object.freeze({label:'Soft pop',seconds:.22}),
  bass:Object.freeze({label:'Bass hit',seconds:.65}),
  riser:Object.freeze({label:'Air riser',seconds:1.8}),
  chime:Object.freeze({label:'Glass chime',seconds:.95})
});
export const CUT_SOUND_LIMITS=Object.freeze({maxSfxSeconds:3,minSfxSeconds:.15,maxPCMSeconds:180,minSampleRate:8000,maxSampleRate:48000,maxWaveformBins:1024});
const SR=24000,TAU=Math.PI*2;
function prng(seed){let x=seed>>>0;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
function bounded(n,lo,hi,label){if(typeof n!=='number'||!Number.isFinite(n)||n<lo||n>hi)throw Error(label+' must be between '+lo+' and '+hi+'.');return n;}
function fade(t,d,a=.008,r=.045){return Math.max(0,Math.min(1,t/a,(d-t)/r));}
function safeSample(x){return Number.isFinite(x)?Math.max(-1,Math.min(1,x)):0;}
export function validateCutPCM(pcm){
  if(!pcm||!Array.isArray(pcm.channels)||pcm.channels.length<1||pcm.channels.length>2)throw Error('Use decoded mono or stereo PCM.');
  const sr=bounded(pcm.sampleRate,CUT_SOUND_LIMITS.minSampleRate,CUT_SOUND_LIMITS.maxSampleRate,'Sample rate'),n=pcm.channels[0]?.length;
  if(!Number.isInteger(sr)||!Number.isInteger(n)||n<1||n>sr*CUT_SOUND_LIMITS.maxPCMSeconds)throw Error('PCM must be 180 seconds or shorter.');
  if(!pcm.channels.every(x=>x instanceof Float32Array&&x.length===n))throw Error('PCM channels must be equal-length Float32Array values.');
  return {sampleRate:sr,length:n,duration:n/sr,channels:pcm.channels.length};
}
export function makeCutSfx({type='whoosh',seconds,variation=1}={}){
  if(!Object.hasOwn(CUT_SFX_TYPES,type))throw Error('Choose a supported original sound effect.');
  seconds=bounded(seconds??CUT_SFX_TYPES[type].seconds,CUT_SOUND_LIMITS.minSfxSeconds,CUT_SOUND_LIMITS.maxSfxSeconds,'Sound duration');
  bounded(variation,1,16,'Variation');if(!Number.isInteger(variation))throw Error('Variation must be an integer.');
  const n=Math.round(seconds*SR),duration=n/SR,x=new Float32Array(n);
  const rand=prng((0x2fa9bc+variation*15551+Object.keys(CUT_SFX_TYPES).indexOf(type)*4079)>>>0);
  const pitch=1+(variation-8.5)*.0075;
  let low=0,high=0,phase=0,peak=0;
  for(let i=0;i<n;i++){
    const t=i/SR,u=t/duration,w=rand()*2-1;let y=0;
    // One-pole noise filters and sine components create gentle original foley.
    if(type==='whoosh'){
      low+=(.022+.16*Math.sin(Math.PI*u))*(w-low);high+=(.009+.019*u)*(low-high);
      phase+=TAU*(120+330*u)*pitch/SR;
      y=(low-high)*.50+.045*Math.sin(phase);y*=Math.pow(Math.sin(Math.PI*u),1.3);
    }else if(type==='pop'){
      phase+=TAU*(125+320*Math.exp(-u*6))*pitch/SR;
      low+=.14*(w-low);y=(Math.sin(phase)*.73+.20*Math.sin(phase*2)*Math.exp(-u*18)+.07*low)*Math.exp(-u*8);
    }else if(type==='bass'){
      phase+=TAU*(44+46*Math.exp(-u*8))*pitch/SR;
      y=(.85*Math.sin(phase)+.11*Math.sin(phase*2)*Math.exp(-u*4))*Math.exp(-u*3.4);
    }else if(type==='riser'){
      low+=(.035+.12*u)*(w-low);high+=.017*(low-high);
      phase+=TAU*(90+500*u*u)*pitch/SR;
      y=(low-high)*.36+.18*Math.sin(phase)+.06*Math.sin(phase*1.5);y*=Math.pow(u,1.65);
    }else{
      const f=440*pitch,tone=TAU*f*t;
      y=(.54*Math.sin(tone)+.24*Math.sin(tone*1.5)+.085*Math.sin(tone*2.005)*Math.exp(-u*4)+.035*Math.sin(tone*3.013)*Math.exp(-u*9))*Math.exp(-u*4.5);
    }
    y*=fade(t,duration,.007,Math.min(.08,duration*.26));
    x[i]=y;peak=Math.max(peak,Math.abs(y));
  }
  if(!(peak>0))throw Error('Unable to generate sound.');
  const factor=.53/peak;
  for(let i=0;i<n;i++)x[i]*=factor;
  x[0]=0;x[n-1]=0;
  const pcm={sampleRate:SR,channels:[x]},wav=encodeWAV(pcm);
  return {type,pcm,wav,blob:new Blob([wav],{type:'audio/wav'}),name:`lityfied-cut-${type}-v${variation}.wav`,duration};
}
// Returns one nonnegative peak-amplitude Float32Array bin per display column.
export function extractCutWaveform(pcm,bins=128){
  const {length}=validateCutPCM(pcm);
  bounded(bins,1,CUT_SOUND_LIMITS.maxWaveformBins,'Waveform bins');if(!Number.isInteger(bins))throw Error('Waveform bins must be an integer.');
  const output=new Float32Array(Math.min(bins,length));
  for(let j=0;j<output.length;j++){
    const a=Math.floor(j*length/output.length),b=Math.floor((j+1)*length/output.length);let peak=0;
    for(const channel of pcm.channels)for(let i=a;i<b;i++)peak=Math.max(peak,Math.abs(safeSample(channel[i])));
    output[j]=peak;
  }
  return output;
}
function median(a){const s=Array.from(a).sort((a,b)=>a-b);if(!s.length)return 0;const m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;}
export function estimateCutBeats(pcm){
  const {sampleRate,length,duration}=validateCutPCM(pcm);
  // 10ms RMS frames, then onset energy against trailing 120ms background.
  // Peak extraction deliberately refuses stable tempo when fewer than 4 events.
  const frame=Math.max(1,Math.round(sampleRate*.01)),dt=frame/sampleRate,frames=Math.ceil(length/frame);
  const env=new Float32Array(frames),flux=new Float32Array(frames);
  for(let j=0;j<frames;j++){
    const a=j*frame,b=Math.min(length,a+frame);let sum=0;
    for(const ch of pcm.channels)for(let i=a;i<b;i++){const x=safeSample(ch[i]);sum+=x*x;}
    env[j]=Math.sqrt(sum/((b-a)*pcm.channels.length));
  }
  let maxFlux=0,base=0;
  for(let j=0;j<frames;j++){
    base=0;let count=0;
    for(let k=Math.max(0,j-12);k<Math.max(0,j-2);k++){base+=env[k];count++;}
    const background=count?base/count:0;
    const previous=j?env[j-1]:0;
    flux[j]=Math.max(0,env[j]-Math.max(previous*.90,background*1.05));
    maxFlux=Math.max(maxFlux,flux[j]);
  }
  if(maxFlux<.008)return {markers:[],bpm:null,confidence:0,method:'RMS onset estimate; no stable transient pattern'};
  const med=median(flux),threshold=Math.max(.009,maxFlux*.16,med*4.0),minGap=Math.round(.18/dt),markers=[],indices=[];
  for(let j=0;j<frames;j++){
    if(flux[j]<threshold||env[j]<.013)continue;
    if((j>0&&flux[j]<flux[j-1])||(j+1<frames&&flux[j]<=flux[j+1]))continue;
    const last=indices.at(-1);
    if(last!==undefined&&j-last<minGap){if(flux[j]>flux[last])indices[indices.length-1]=j;}
    else indices.push(j);
  }
  for(const j of indices)markers.push(Math.min(duration,Number((j*dt).toFixed(3))));
  const intervals=markers.slice(1).map((t,i)=>t-markers[i]),eligible=intervals.filter(x=>x>=.28&&x<=1.3);
  const period=median(eligible);
  const confidence=period&&intervals.length?Math.min(1,intervals.filter(v=>Math.abs(v-period)<=Math.max(.035,period*.12)).length/intervals.length):0;
  const bpm=markers.length>=4&&eligible.length>=3&&confidence>=.70?Math.round(60/period):null;
  return {markers,bpm,confidence:bpm===null?0:Number(confidence.toFixed(2)),method:'RMS onset estimate; markers are approximate and require review'};
}
