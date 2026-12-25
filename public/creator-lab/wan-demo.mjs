import {generateWanDemo} from './wan-demo-core.mjs';
import {inspectImage} from './graphics-workflow-core.js';
const $=id=>document.getElementById(id), status=text=>$('status').textContent=text;
let ref=null,previewURL=null,videoURL=null,controller=null,selection=0;
function revokePreview(){if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('wan-preview').removeAttribute('src');$('reference-preview').hidden=true;}
function revokeVideo(){if(videoURL)URL.revokeObjectURL(videoURL);videoURL=null;const v=$('wan-video');v.pause();v.removeAttribute('src');v.load();$('wan-download').removeAttribute('href');$('result').hidden=true;}
function enable(){const busy=!!controller;$('wan-generate').disabled=busy||!ref;$('wan-stop').disabled=!busy;$('wan-image').disabled=busy;$('wan-prompt').disabled=busy;$('wan-duration').disabled=busy;$('wan-seed').disabled=busy;$('wan-consent').disabled=busy;$('wan-clear').disabled=busy;}
$('wan-image').addEventListener('change',async()=>{
 const token=++selection;ref=null;enable();revokePreview();revokeVideo();$('wan-consent').checked=false;
 const f=$('wan-image').files?.[0];if(!f){status('Choose a reference image.');return;}
 try{
  if(f.size>8*1024*1024)throw Error('Image exceeds 8 MiB.');
  const dims=inspectImage(new Uint8Array(await f.arrayBuffer()),f.type,8_000_000),u=URL.createObjectURL(f);let im=new Image();im.src=u;
  try{await im.decode();if(im.naturalWidth!==dims.width||im.naturalHeight!==dims.height)throw Error('Image dimensions disagree.');}catch(e){URL.revokeObjectURL(u);throw e;}
  if(token!==selection){URL.revokeObjectURL(u);return;}
  ref=f;previewURL=u;$('wan-preview').src=u;$('wan-image-info').textContent=dims.width+' × '+dims.height+' · local preview';$('reference-preview').hidden=false;status('Reference checked locally. Confirm consent before any upload.');
 }catch(e){if(token===selection)status(e.message||'Image could not be read.');}
 finally{enable();}
});
$('wan-form').addEventListener('submit',async e=>{
 e.preventDefault();if(controller||!ref||!$('wan-consent').checked)return;
 revokeVideo();const ctl=new AbortController();controller=ctl;enable();const timer=setTimeout(()=>ctl.abort('timeout'),240000);
 try{
  const blob=await generateWanDemo({file:ref,prompt:$('wan-prompt').value,duration:Number($('wan-duration').value),seed:Number($('wan-seed').value),consent:true,signal:ctl.signal,progress:status});
  if(ctl.signal.aborted)return;
  videoURL=URL.createObjectURL(blob);const v=$('wan-video');v.src=videoURL;$('wan-download').href=videoURL;$('result').hidden=false;
  status('The provider returned an MP4. Play and review the clip before downloading.');
 }catch(e){status(ctl.signal.aborted?'Stopped waiting. A remote job may still finish; no retry or payment was attempted.':(e.message||'The free provider is unavailable. Open its manual demo to try later.'));}
 finally{clearTimeout(timer);controller=null;enable();}
});
$('wan-video').addEventListener('loadedmetadata',()=>{$('wan-details').textContent=$('wan-video').videoWidth+' × '+$('wan-video').videoHeight+' · '+$('wan-video').duration.toFixed(2)+' seconds · provider output';});
$('wan-video').addEventListener('error',()=>{revokeVideo();status('Provider MP4 could not be decoded; no clip was accepted.');});
$('wan-stop').addEventListener('click',()=>controller?.abort('user'));
$('wan-clear').addEventListener('click',()=>{selection++;ref=null;revokePreview();revokeVideo();$('wan-form').reset();enable();status('Local workspace cleared.');});
window.addEventListener('pagehide',()=>{controller?.abort('pagehide');revokePreview();revokeVideo();});

enable();
