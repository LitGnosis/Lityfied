import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCaption,updateCue,exportCaption,importProject,exportProject,status,MAX_BYTES,LANGUAGES} from '../public/creator-lab/localization-core.mjs';
const srt='1\r\n00:00:01,235 --> 00:00:02,567\r\nHello.\r\n\r\n2\r\n00:01:00,001 --> 00:01:02,999\r\nGoodbye.';
const text={en:['Hello.','Goodbye.'],es:['Hola.','Adiós.'],pt:['Olá.','Adeus.'],fr:['Bonjour.','Au revoir.'],hi:['नमस्ते।','अलविदा।'],ar:['مرحبا.','وداعا.']};
test('All six actual SRT and VTT exports round-trip identical exact milliseconds',()=>{
 const p=parseCaption(srt);for(const l of LANGUAGES){
  text[l].forEach((t,i)=>updateCue(p,i,l,t));
  for(const ext of ['srt','vtt']){
   const raw=exportCaption(p,l,ext);const r=parseCaption(raw,l);
   assert.deepEqual(r.cues.map(c=>[c.start,c.end]),[[1235,2567],[60001,62999]]);
   assert.deepEqual(r.cues.map(c=>c.translations[l]),text[l]);
  }
 }
 assert.deepEqual(importProject(exportProject(p)),p);
});
test('VTT optional hours, Unicode source, NOTE and overlapping cues',()=>{
 const p=parseCaption('WEBVTT\n\nNOTE example only\n\nfirst\n00:01.010 --> 00:02.010\nمرحبا\n\n00:01.900 --> 00:03.030\nوداعا','ar');
 assert.equal(p.cues[0].start,1010);assert.equal(p.cues[1].end,3030);assert.equal(status(p,'ar'),2);
});
test('Reject incomplete language and unsafe text',()=>{
 const p=parseCaption(srt);assert.throws(()=>exportCaption(p,'ar','srt'),/Complete every cue/);
 for(const v of ['<script>bad</script>','a --> b','a\n\nb','a\u0000'])assert.throws(()=>updateCue(p,0,'en',v));
 assert.throws(()=>parseCaption('1\n00:00:01,000 --> 00:00:00,000\nInvalid'));
 assert.throws(()=>parseCaption('WEBVTT\n\n00:00.000 --> 00:00.500 align:start\nNot supported'));
 assert.throws(()=>parseCaption('x'.repeat(MAX_BYTES+1)));
});
test('Reject malicious/malformed JSON and impossible timing',()=>{
 const p=parseCaption(srt);p.cues[0].start=-1;assert.throws(()=>importProject(JSON.stringify(p)));
 assert.throws(()=>importProject('{"schema":"lityfied-localization/v1","source":"en","cues":[]}'));
});
