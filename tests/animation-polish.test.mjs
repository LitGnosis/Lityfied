import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateAnimationProject,animationSrt,recordingFormat,animationDimensions} from '../public/ai-studio/animation.js';
const raw={schema:'lityfied-local-animation',version:1,title:'Original',shape:'16:9',quality:'1080',burnCaptions:true,audio:null,scenes:[{title:'Title',caption:'First caption.',theme:'cosmic',motion:'push',seconds:2,color:'#cf9d57',image:null}]};
test('older animation projects preserve the original look and captions by default',()=>{
 const p=validateAnimationProject(raw);assert.equal(p.look,'original');assert.equal(p.captionStyle,'classic');assert.match(animationSrt(p),/00:00:00,000 --> 00:00:02,000/);
 assert.equal(animationSrt(validateAnimationProject({...raw,look:'amber',captionStyle:'settle'})),animationSrt(p));
 assert.deepEqual(animationDimensions('16:9','1080'),[1920,1080]);
});
test('optional look/caption styles are bounded enumerations and survive JSON roundtrip',()=>{
 for (const look of ['original','amber','noir','twilight'])for(const captionStyle of ['classic','cinema','settle']){
  const p=validateAnimationProject({...raw,look,captionStyle});
  assert.equal(p.look,look);assert.equal(p.captionStyle,captionStyle);
  assert.deepEqual(validateAnimationProject(JSON.parse(JSON.stringify(p))),p);
 }
 const p=validateAnimationProject({...raw,look:'url(https://example.invalid)',captionStyle:'unexpected'});
 assert.equal(p.look,'original');assert.equal(p.captionStyle,'classic');
 assert.equal(recordingFormat('auto',false,v=>v==='video/mp4;codecs=avc1').ext,'mp4');
});
