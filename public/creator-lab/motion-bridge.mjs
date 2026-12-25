import {MAX_IMAGE_BYTES,MAX_PIXELS,referenceMetadata,makeMotionManifest} from './motion-bridge-core.mjs';
import {inspectImage} from './graphics-workflow-core.js';
const $=id=>document.getElementById(id);
let ref=null,url=null,manifest=null,generation=0,pending=false;
const status=text=>{$('status').textContent=text};
function revoke(){if(url)URL.revokeObjectURL(url);url=null;}
function invalidate(){manifest=null;$('result').hidden=true;}
function clearRef(){generation++;pending=false;ref=null;revoke();$('preview').removeAttribute('src');$('reference').value='';$('reference-preview').hidden=true;$('prepare').disabled=false;invalidate();}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);}
$('reference').addEventListener('change',async()=>{
 const f=$('reference').files[0];clearRef();if(!f)return;const token=++generation;pending=true;$('prepare').disabled=true;status('Reading the private image on this device…');
 try{
  if(f.size>MAX_IMAGE_BYTES)throw Error('Image exceeds 8 MiB.');
  const bytes=new Uint8Array(await f.arrayBuffer()),dims=inspectImage(bytes,f.type,MAX_PIXELS);
  const digest=await crypto.subtle.digest('SHA-256',bytes),hash=[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(token!==generation)return;
  const tmp=URL.createObjectURL(f);
  try{const image=new Image();image.src=tmp;await image.decode();if(image.naturalWidth!==dims.width||image.naturalHeight!==dims.height)throw Error('Image header and decoding dimensions disagree.');}
  catch(error){URL.revokeObjectURL(tmp);throw error;}
  if(token!==generation){URL.revokeObjectURL(tmp);return;}
  ref={file:f,meta:referenceMetadata({type:f.type,bytes:f.size,...dims,sha256:hash})};url=tmp;$('preview').src=url;$('reference-info').textContent=dims.width+' × '+dims.height+' · '+ref.meta.name+' · local only';$('reference-preview').hidden=false;status('Reference checked locally. Download the exact reference file and manifest together.');
 }catch(error){if(token===generation)status(error.message||'Could not decode image.');}
 finally{if(token===generation){pending=false;$('prepare').disabled=false;}}
});
$('clear-reference').addEventListener('click',()=>{clearRef();status('Reference removed.');});
$('download-reference').addEventListener('click',()=>{if(ref)download(ref.file,ref.meta.name);});
for(const id of ['title','aspect','seed','prompts','rights'])$(id).addEventListener('input',invalidate);
$('example').addEventListener('click',()=>{$('title').value='The Last Signal';$('prompts').value='Photorealistic cinematic wide shot of a quiet observatory before dawn, warm practical lights and distant mountains, camera slowly pushes in.\nMedium shot of an original fictional astronomer studying a softly pulsing monitor, realistic hands, natural posture, slow lateral camera movement.\nClose-up of the observatory window as the first sunlight crosses the glass, restrained movement, realistic lighting and textures.';$('rights').checked=false;invalidate();status('Sample loaded. Edit to make it yours and confirm rights.');});
$('motion-form').addEventListener('submit',e=>{e.preventDefault();if(pending)return;invalidate();try{
 manifest=makeMotionManifest({title:$('title').value,aspect:$('aspect').value,prompts:$('prompts').value,seed:Number($('seed').value),reference:ref?.meta||null,rightsConfirmed:$('rights').checked});
 $('summary').textContent=manifest.shots.length+' planned shots · '+(manifest.shots.length*manifest.plannedSeconds).toFixed(1)+' seconds before editorial trimming';
 $('shots').replaceChildren(...manifest.shots.map(s=>{const li=document.createElement('li');li.textContent=s.id+' · '+s.prompt+' · seed '+s.seed+' ';const copy=document.createElement('button');copy.type='button';copy.textContent='Copy prompt';copy.setAttribute('aria-label','Copy '+s.id+' prompt');copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(s.prompt);status(s.id+' prompt copied. Nothing was sent to an external service.');}catch{status('Clipboard unavailable. Select and copy your original prompt above.');}});li.append(copy);return li;}));$('result').hidden=false;status('Manifest prepared locally. No inference or video generation has occurred.');
 }catch(error){status(error.message);}});
$('download').addEventListener('click',()=>{if(manifest)download(new Blob([JSON.stringify(manifest,null,2)+'\n'],{type:'application/json'}),'manifest.json');});
$('clear').addEventListener('click',()=>{clearRef();$('motion-form').reset();invalidate();status('Private workspace cleared.');});
window.addEventListener('pagehide',revoke);

$('reference').disabled=false;$('example').disabled=false;$('prepare').disabled=false;
