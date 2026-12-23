import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cutDimensions,cutRecordingFormat} from '../public/creator-lab/editor/cut-render.js';
test('real aspect dimensions: portrait, landscape, square and 4:5',()=>{
 for(const [aspect,dims] of [['16:9',[1280,720]],['9:16',[720,1280]],['1:1',[720,720]],['4:5',[720,900]]])assert.deepEqual(cutDimensions(aspect),dims);
 assert.deepEqual(cutDimensions('4:5','1080'),[1080,1350]);
});
test('format selection never drops a selected audio lane to make a silent MP4',()=>{
 const capable=x=>['video/mp4;codecs=avc1','video/webm;codecs=vp8,opus'].includes(x);
 assert.equal(cutRecordingFormat('auto',false,capable).extension,'mp4');
 assert.equal(cutRecordingFormat('mp4',true,capable).extension,'webm');
 assert.match(cutRecordingFormat('mp4',true,capable).reason,/selected audio retained/);
 assert.equal(cutRecordingFormat('auto',true,x=>x==='video/mp4;codecs=avc1'),null);
 assert.equal(cutRecordingFormat('auto',true,x=>x==='video/mp4;codecs=avc1,mp4a.40.2').extension,'mp4');
});
