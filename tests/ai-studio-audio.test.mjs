import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzePCM,trimPCM,mixPCM,normalizePCM,encodeWAV,segmentRanges,parseCaptions,serializeCaptions,parseTimestamp,formatTimestamp,validatePCM} from '../public/ai-studio/audio.js';
const pcm=(values,rate=8000)=>({sampleRate:rate,channels:values.map(a=>Float32Array.from(a))});
test('measure real PCM and account for full-scale samples',()=>{
 const s=analyzePCM(pcm([[0,.5,-1,1]]));
 assert.equal(s.peak,1);assert.equal(s.atOrOverFullScale,2);assert.equal(s.length,4);assert.equal(s.duration,.0005);assert.equal(s.rms,.75);
});
test('trim sample-rounded and reject invalid bounds',()=>{
 const a=pcm([[0,1,2,3,4]]);
 assert.deepEqual([...trimPCM(a,.000125,.0005).channels[0]],[1,2,3]);
 assert.throws(()=>trimPCM(a,.0005,.000125),/after/);
 assert.throws(()=>trimPCM(a,-1),/between/);
});
test('gain and stereo mixing account for offset, duration, no hidden loop',()=>{
 const main=pcm([[.25,.25,.25,.25]]);
 const bg=pcm([[.5,-.5],[.25,-.25]]);
 const mix=mixPCM(main,bg,{mainDb:0,bgDb:0,bgOffset:1/8000});
 assert.deepEqual([...mix.channels[0]],[.25,.75,-.25,.25]);
 assert.deepEqual([...mix.channels[1]],[.25,.5,0,.25]);
 assert.deepEqual([...mixPCM(main,bg,{bgDb:0,loopBackground:true}).channels[0]],[.75,-.25,.75,-.25]);
});
test('background resample and gain decibels',()=>{
 const main=pcm([[0,0,0,0]],16000), bg=pcm([[0,.5]],8000);
 const a=mixPCM(main,bg,{bgDb:0});
 assert.deepEqual([...a.channels[0]],[0,.25,.5,.5]);
 const b=mixPCM(pcm([[.5]]),null,{mainDb:-6});
 assert.ok(Math.abs(b.channels[0][0]-.2505936)<1e-6);
});
test('fades preserve clip length and end zero',()=>{
 const a=mixPCM(pcm([[1,1,1,1,1,1]]),null,{fadeIn:2/8000,fadeOut:2/8000});
 assert.deepEqual([...a.channels[0]],[0,.5,1,1,.5,0]);
 assert.throws(()=>mixPCM(pcm([[1,1]]),null,{fadeIn:2/8000,fadeOut:2/8000}),/must fit/);
});
test('normalize dBFS without clipping and preserve silence',()=>{
 const a=normalizePCM(pcm([[2,-1,0]]),-1);
 assert.ok(Math.abs(analyzePCM(a).peakDb+1)<1e-6);
 assert.equal(analyzePCM(a).atOrOverFullScale,0);
 assert.deepEqual([...normalizePCM(pcm([[0,0]])).channels[0]],[0,0]);
});
test('WAV headers and interleaved PCM 16-bit samples are correct',()=>{
 const data=encodeWAV(pcm([[1,-1],[.5,-.5]])); const v=new DataView(data);
 assert.equal(Buffer.from(data).subarray(0,4).toString(),'RIFF');
 assert.equal(v.getUint32(4,true),44);assert.equal(v.getUint16(20,true),1);assert.equal(v.getUint16(22,true),2);assert.equal(v.getUint32(24,true),8000);assert.equal(v.getUint16(34,true),16);assert.equal(v.getUint32(40,true),8);
 assert.deepEqual([44,46,48,50].map(i=>v.getInt16(i,true)),[32767,16384,-32768,-16384]);
});
test('segment ranges cover exact decoded frames with no gaps/overlap',()=>{
 const a={sampleRate:44100,channels:[new Float32Array(44101)]};
 const ranges=segmentRanges(a,.3);
 assert.equal(ranges.length,4);
 assert.equal(ranges.reduce((n,r)=>n+validatePCM(trimPCM(a,r.start,r.end)).length,0),44101);
 assert.throws(()=>segmentRanges({sampleRate:8000,channels:[new Float32Array(168000)]},.1),/20 files/);
});
test('SRT, VTT and manually timed TSV round trip including Unicode',()=>{
 const t='0.000\t2.500\tHola, lumière\n2.5\t4.256\tنور';
 const cues=parseCaptions(t);
 assert.equal(cues[1].end,4.256);
 assert.deepEqual(parseCaptions(serializeCaptions(cues,'srt')),cues);
 assert.deepEqual(parseCaptions(serializeCaptions(cues,'vtt')),cues);
 assert.equal(parseTimestamp('01:02:03,456'),3723.456);
 assert.equal(formatTimestamp(59.9999),'00:01:00.000');
});
test('reject malformed or overlapping cues and markup',()=>{
 for(const x of ['0\t0\tX','0\t2\tx\n1\t3\ty','0\t1\t<script>x</script>','00:69:00.000\t1\tX','WEBVTT\n\nSTYLE\ncolor:red','1\n00:00:00,000 --> 00:00:01,000 align:left\nX'])assert.throws(()=>parseCaptions(x));
});
test('input caps and sample validity',()=>{
 assert.throws(()=>validatePCM(pcm([[],[]])),/180 seconds/);
 assert.throws(()=>validatePCM(pcm([[1],[1],[1]])),/mono or stereo/);
 assert.throws(()=>validatePCM(pcm([[1]],96000)),/Sample rate/);
 assert.throws(()=>validatePCM(pcm([[1,2],[1]])),/channel lengths/);
 assert.throws(()=>normalizePCM(pcm([[1]]),10),/Peak target/);
});
