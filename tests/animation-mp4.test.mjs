import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recordingFormat,animationDimensions} from '../public/ai-studio/animation.js';
const supported=(...values)=>v=>values.includes(v);
test('native silent H264 MP4 is selected while missing AAC preserves soundtrack in WebM',()=>{
 const f=supported('video/mp4;codecs=avc1','video/webm;codecs=vp8,opus');
 assert.deepEqual(recordingFormat('mp4',false,f),{mime:'video/mp4;codecs=avc1',label:'MP4',ext:'mp4',reason:''});
 const a=recordingFormat('mp4',true,f);assert.equal(a.ext,'webm');assert.match(a.reason,/soundtrack preserved/);
 assert.equal(recordingFormat('webm',false,f).ext,'webm');
 assert.equal(recordingFormat('auto',false,f).ext,'mp4');
 assert.equal(recordingFormat('auto',true,f).ext,'webm');
});
test('explicit H264/AAC is required for soundtrack MP4; unsupported encoders do not yield fake files',()=>{
 assert.equal(recordingFormat('mp4',true,supported('video/mp4;codecs=avc1,mp4a.40.2')).ext,'mp4');
 assert.equal(recordingFormat('mp4',true,supported('video/mp4','video/mp4;codecs=avc1')),null);
 assert.equal(recordingFormat('mp4',false,supported('video/mp4')),null);
 assert.equal(recordingFormat('webm',true,supported('video/webm')).ext,'webm');
 assert.deepEqual(animationDimensions('16:9','1080'),[1920,1080]);
});
