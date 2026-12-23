import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {composeJingle,makeJingleWAV,JINGLE_MOODS} from '../public/ai-studio/jingle.js';
import {analyzePCM} from '../public/ai-studio/audio.js';
const hash=x=>createHash('sha256').update(Buffer.from(x)).digest('hex');
for (const mood of Object.keys(JINGLE_MOODS)) for (const seconds of [15,30]) test(`${mood} ${seconds}s actual PCM and WAV`,()=>{
 const options={mood,seconds,bpm:95,key:'E♭',variation:3};
 const pcm=composeJingle(options),a=analyzePCM(pcm),wav=makeJingleWAV(options),v=new DataView(wav);
 assert.equal(a.duration,seconds);assert.equal(a.sampleRate,24000);assert.equal(a.channelCount,2);
 assert.ok(a.peak>.08&&a.peak<=.721);assert.equal(a.atOrOverFullScale,0);assert.ok(a.rms>.009);
 assert.equal(pcm.channels[0][0],0);assert.equal(pcm.channels[1].at(-1),0);
 assert.ok(pcm.channels[0].every(Number.isFinite));assert.ok(pcm.channels[1].every(Number.isFinite));
 assert.equal(v.getUint16(20,true),1);assert.equal(v.getUint16(22,true),2);assert.equal(v.getUint32(24,true),24000);assert.equal(v.getUint16(34,true),16);
 assert.equal(v.getUint32(40,true),seconds*24000*4);assert.equal(wav.byteLength,44+seconds*24000*4);
});
test('deterministic and distinct settings',()=>{
 const base={mood:'calm',seconds:15,bpm:78,key:'C',variation:1},first=hash(makeJingleWAV(base));
 assert.equal(first,hash(makeJingleWAV(base)));
 for(const change of [{variation:2},{mood:'focus'},{key:'G'},{bpm:79}])assert.notEqual(first,hash(makeJingleWAV({...base,...change})));
});
test('reject invalid options before allocation',()=>{
 for(const x of [{seconds:500},{seconds:Infinity},{key:'invalid'},{mood:'__proto__'},{bpm:0},{bpm:144.2},{variation:9}])assert.throws(()=>composeJingle(x));
});
test('bounded extreme BPM and key',()=>{
 for(const bpm of [60,144])for(const key of ['C','B']){const a=analyzePCM(composeJingle({bpm,key,seconds:15,variation:8,mood:'focus'}));assert.ok(a.peak>0&&a.peak<1);assert.ok(Number.isFinite(a.rmsDb));}
});
