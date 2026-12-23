import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeCutSfx,CUT_SFX_TYPES,extractCutWaveform,estimateCutBeats,validateCutPCM} from '../public/creator-lab/editor/cut-sound.js';
import {analyzePCM} from '../public/ai-studio/audio.js';
const hash=x=>createHash('sha256').update(Buffer.from(x)).digest('hex');
for(const type of Object.keys(CUT_SFX_TYPES))test(type+' WAV actual and bounded peak',()=>{
  const s=makeCutSfx({type,variation:3}), stats=analyzePCM(s.pcm),v=new DataView(s.wav);
  assert.ok(Math.abs(s.duration-CUT_SFX_TYPES[type].seconds)<1/24000);
  assert.ok(stats.peak>.2&&stats.peak<=.531);assert.equal(stats.atOrOverFullScale,0);
  assert.ok(stats.rms>.005);assert.equal(s.pcm.channels[0][0],0);assert.equal(s.pcm.channels[0].at(-1),0);
  assert.equal(s.blob.type,'audio/wav');assert.equal(s.blob.size,s.wav.byteLength);
  assert.equal(v.getUint16(20,true),1);assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(24,true),24000);assert.equal(v.getUint16(34,true),16);assert.equal(v.getUint32(40,true),s.pcm.channels[0].length*2);
  assert.equal(hash(s.wav),hash(makeCutSfx({type,variation:3}).wav));
  assert.notEqual(hash(s.wav),hash(makeCutSfx({type,variation:4}).wav));
});
test('waveform finds impulses, bounded and finite',()=>{
 const a=new Float32Array(8000);a[110]=.8;a[4190]=-.6;
 const b=extractCutWaveform({sampleRate:8000,channels:[a]},8);
 assert.equal(b.length,8);assert.ok(Math.abs(b[0]-.8)<1e-6);assert.ok(Math.abs(b[4]-.6)<1e-6);assert.equal(b[7],0);
});
test('beat estimate finds deterministic 120 BPM pulse fixture; never invents silence tempo',()=>{
 const sr=8000,x=new Float32Array(sr*5);
 for(let b=.25;b<4.5;b+=.5)for(let i=0;i<sr*.04;i++)x[Math.round(b*sr)+i]=.6*Math.sin(2*Math.PI*150*i/sr)*Math.exp(-i/(sr*.013));
 const result=estimateCutBeats({sampleRate:sr,channels:[x]});
 assert.equal(result.bpm,120);assert.ok(result.markers.length>=8);assert.ok(result.markers.every((v,i)=>Math.abs(v-(.25+i*.5))<=.02));
 const quiet=estimateCutBeats({sampleRate:sr,channels:[new Float32Array(sr)]});assert.equal(quiet.bpm,null);assert.deepEqual(quiet.markers,[]);
});
test('noise-like irregular pulses do not force a tempo',()=>{
 const sr=8000,x=new Float32Array(sr*5);
 for(const b of [.2,.48,1.5,2.1,3.95])for(let i=0;i<sr*.045;i++)x[Math.round(b*sr)+i]=.6*Math.sin(2*Math.PI*160*i/sr)*Math.exp(-i/(sr*.013));
 const result=estimateCutBeats({sampleRate:sr,channels:[x]});assert.equal(result.bpm,null);assert.ok(result.markers.length>=4);
});
test('limits refuse invalid type/duration/variation/bin or unbounded PCM',()=>{
 for(const a of [{type:'__proto__'},{type:'riser',seconds:3.01},{seconds:.14},{seconds:Infinity},{variation:1.2}])assert.throws(()=>makeCutSfx(a));
 assert.throws(()=>extractCutWaveform({sampleRate:8000,channels:[new Float32Array(4)]},1025));
 assert.throws(()=>validateCutPCM({sampleRate:96000,channels:[new Float32Array(1)]}));
 const s=makeCutSfx({type:'riser',seconds:3});assert.equal(s.wav.byteLength,144044);assert.equal(s.duration,3);
});
