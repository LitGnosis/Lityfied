import test from 'node:test';
import assert from 'node:assert/strict';
import {readVerifiedPack,readCMU,englishToIPA,tokenizeIPA} from '../public/ai-studio/neural-audio-core.js';
import {AUDIO_MODELS} from '../public/ai-studio/neural-audio-manifest.js';
function tinyZIP(name,contents=Buffer.from([1]),{flags=0,method=0,noEOCD=false}={}) {
 const file=Buffer.from(name),local=Buffer.alloc(30);
 local.writeUint32LE(0x04034b50,0);local.writeUint16LE(20,4);local.writeUint16LE(flags,6);local.writeUint16LE(method,8);local.writeUInt32LE(contents.length,18);local.writeUInt32LE(contents.length,22);local.writeUInt16LE(file.length,26);
 const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(file.length,28);
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(46+file.length,12);end.writeUInt32LE(30+file.length+contents.length,16);
 return new Blob([local,file,contents,central,file,...(noEOCD?[]:[end])]);
}
test('manifest approved model IDs, known SHA and model weights under 100 MB each',()=>{
 assert.equal(AUDIO_MODELS.kokoro.files['onnx/model_quantized.onnx'].bytes,92361116);
 assert.equal(AUDIO_MODELS.whisper.files['onnx/decoder_model_merged_quantized.onnx'].sha256,'dbb2e063b7fbc41d9803b9698f93ecb035c50cbb3fb87b56cb131e4a5eb99059');
 assert.ok(Object.values(AUDIO_MODELS).flatMap(x=>Object.values(x.files)).every(v=>/^[a-f0-9]{64}$/.test(v.sha256)&&v.bytes<100000000));
});
test('reject random bytes, compressed zip, encrypted zip, descriptor and unsafe archive path',async()=>{
 await assert.rejects(readVerifiedPack(new Blob(['junk']),'kokoro'),/ZIP/);
 for(const z of [tinyZIP('config.json',undefined,{method:8}),tinyZIP('config.json',undefined,{flags:1}),tinyZIP('config.json',undefined,{flags:8})])await assert.rejects(readVerifiedPack(z,'kokoro'),/uncompressed/);
 await assert.rejects(readVerifiedPack(tinyZIP('../config.json'),'kokoro'),/Unsafe/);
});
test('reject wrong-size and wrong-hash model file',async()=>{
 await assert.rejects(readVerifiedPack(tinyZIP('config.json'),'kokoro'),/Incorrect/);
 await assert.rejects(readVerifiedPack(tinyZIP('config.json',Buffer.alloc(44)),'kokoro'),/Integrity mismatch/);
});
test('reject unrelated assets, missing files and incomplete central directory',async()=>{
 await assert.rejects(readVerifiedPack(tinyZIP('execute.js'),'kokoro'),/Unexpected file/);
 await assert.rejects(readVerifiedPack(tinyZIP('LICENSE.txt'),'kokoro'),/Missing approved/);
 await assert.rejects(readVerifiedPack(tinyZIP('LICENSE.txt',undefined,{noEOCD:true}),'kokoro'),/central directory/);
});
test('real dictionary-format phoneme mapping with stress and alternate skip',()=>{
 const d=readCMU("hello HH AH0 L OW1\nhello(2) HH EH1 L OW0\nworld W ER1 L D\n");
 assert.equal(englishToIPA('Hello, world!',d),'həlˈoʊ, wˈɜɹld!');
 assert.equal(d.size,2);
 assert.throws(()=>englishToIPA('Hello 2',d),/Spell numbers out/);
 assert.throws(()=>englishToIPA('Hello unknown',d),/unknown/);
});
test('IPA tokens exactly match approved vocabulary; no truncation or unknown substitutions',()=>{
 assert.deepEqual(tokenizeIPA('hə lˈoʊ',{h:50,'ə':83,' ':16,l:54,'ˈ':156,o:57,'ʊ':135}),[0,50,83,16,54,156,57,135,0]);
 assert.throws(()=>tokenizeIPA('h$',{h:50,'$':0}),/Unsupported/);
 assert.throws(()=>tokenizeIPA('h'.repeat(401),{h:50}),/400/);
});
