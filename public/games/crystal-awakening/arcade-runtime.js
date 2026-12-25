'use strict';
// Drop-in browser timing and strictly nonmusical, filtered-noise game effects.
(() => {
 const STEP=1/60;
 function fixedStepper(step=STEP,maxSteps=5){
  if(!Number.isFinite(step)||step<=0||step>1||!Number.isInteger(maxSteps)||maxSteps<1||maxSteps>20)throw RangeError('Invalid fixed timestep');
  let previous=null,acc=0;
  return Object.freeze({
   reset(){previous=null;acc=0;},
   advance(now,update){
    if(!Number.isFinite(now)){previous=null;acc=0;return {steps:0,alpha:0};}
    if(previous===null){previous=now;return {steps:0,alpha:0};}
    acc+=Math.min(step*maxSteps,Math.max(0,(now-previous)/1000));previous=now;
    let steps=0;
    while(acc+1e-9>=step&&steps<maxSteps){
     acc=Math.max(0,acc-step);steps++;
     if(update(step,steps)===false){acc=0;break;}
    }
    if(steps===maxSteps&&acc>=step)acc%=step;
    return {steps,alpha:Math.min(1,acc/step)};
   }
  });
 }
 // Every cue is an unpitched noise transient; no oscillator melody, beat,
 // protected recording, instrumental phrase, network asset or music track.
 const CUES=Object.freeze({
  tap:[.035,2450,.035],invalid:[.075,470,.045],crystal:[.09,3600,.065],cascade:[.17,5000,.075],
  complete:[.19,4750,.065],swing:[.065,960,.035],light:[.09,1650,.065],heavy:[.145,420,.085],
  guard:[.105,2850,.07],counter:[.16,4000,.085],hurt:[.12,305,.075],dodge:[.13,1250,.04],reveal:[.18,3200,.055],event:[.08,2000,.045]
 });
 function noiseEffects(){
  const buffers=new WeakMap(),voices=new Set();
  function stopVoice(voice){
   try{voice.source.stop();}catch{}
   for(const n of [voice.source,voice.filter,voice.gain])try{n.disconnect()}catch{}
   voices.delete(voice);
  }
  function stop(){for(const v of [...voices])stopVoice(v);}
  function play(audio,kind,intensity=1){
   if(!audio||audio.state!=='running'||!CUES[kind])return false;
   try{
    let buffer=buffers.get(audio);
    if(!buffer){buffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*.24),audio.sampleRate);const samples=buffer.getChannelData(0);let x=0x91e10da5;for(let i=0;i<samples.length;i++){x^=x<<13;x^=x>>>17;x^=x<<5;samples[i]=(x>>>0)/2147483648-1;}buffers.set(audio,buffer);}
    if(voices.size>=5)stopVoice(voices.values().next().value);
    const [duration,frequency,volume]=CUES[kind],strength=Math.min(4,Math.max(1,Number.isFinite(intensity)?intensity:1)),now=audio.currentTime;
    const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
    source.buffer=buffer;filter.type=kind==='heavy'||kind==='hurt'?'lowpass':'bandpass';filter.frequency.setValueAtTime(Math.min(audio.sampleRate*.42,frequency*(1+(strength-1)*.12)),now);filter.Q.value=.65;
    gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(volume,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    source.connect(filter);filter.connect(gain);gain.connect(audio.destination);
    const voice={source,filter,gain};voices.add(voice);source.onended=()=>stopVoice(voice);
    source.start(now,0,duration);source.stop(now+duration+.01);return true;
   }catch{return false;}
  }
  return Object.freeze({play,stop});
 }
 const api=Object.freeze({STEP,fixedStepper,noiseEffects});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else globalThis.LityfiedArcadeRuntime=api;
})();
