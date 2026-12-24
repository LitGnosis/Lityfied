import {createRenderer} from './renderer.mjs';
import {defaultProject,validateProject,loadDraft,saveDraft,clearDraft,saveAsset,loadAssets,missingAssetIds,clearAssets,importProject,exportProject} from './project.mjs';
import {sceneAt,buildVtt,createVoicePreview} from './dialogue.mjs';
import {recordProject} from './export.mjs';

const $=id=>document.getElementById(id);
const clone=object=>structuredClone(object);
const builtin=[['builtin-kael','Kael'],['builtin-lyra','Lyra'],['builtin-broker','The Broker'],['builtin-vespera','Vespera'],['builtin-cipher-9','Cipher-9']];
const voices=createVoicePreview();
let project=defaultProject(), assets=new Map(), renderer=null, selected=0, castIndex=0, position=0, started=0, raf=0, recording=null, outputUrl='', voiceChoices=[];
const templates=[['Signal on the rooftop','rooftop','cel','builtin-kael','The city is loud. Listen for the signal.','aura'],['The sovereign dojo','dojo','clean','builtin-lyra','Clarity is something we practice.','impact'],['Beyond Sector 9','alley','cel','builtin-broker','What will you choose when the shortcut disappears?','flash'],['Light in the valley','valley','painterly','builtin-vespera','One small light can reveal a path.','aura']];
const status=(text)=>{$('status').textContent=text;};
const fail=(error)=>status(error instanceof Error?error.message:String(error));
const id=()=>crypto.randomUUID();
const current=()=>project.scenes[selected];
const duration=()=>project.scenes.reduce((sum,scene)=>sum+scene.duration,0);
const sceneStart=index=>project.scenes.slice(0,index).reduce((sum,scene)=>sum+scene.duration,0);
const slug=()=>project.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,60).replace(/^-|-$/g,'')||'lityfied-animation';
const set=(name,value)=>{$(name).value=value??'';};
const timeText=n=>Math.floor(n/60)+':'+String(Math.floor(n)%60).padStart(2,'0');
function download(name,text,type){const url=URL.createObjectURL(new Blob([text],{type}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function button(label,handler,active=false){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',String(active));b.addEventListener('click',handler);return b;}
function option(label,value){return new Option(label,value);}
function nameOf(assetId){return assets.get(assetId)?.name??builtin.find(pair=>pair[0]===assetId)?.[1]??'Missing artwork';}
function stop(){cancelAnimationFrame(raf);raf=0;$('play').disabled=Boolean(recording);}
function resize(){const canvas=$('stage'),vertical=project.aspect==='9:16';const w=vertical?540:960,h=vertical?960:540;if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}canvas.parentElement.classList.toggle('vertical',vertical);}
function drawAt(seconds){
  const bounded=Math.min(Math.max(0,seconds),Math.max(0,duration()-.001));
  const hit=sceneAt(project,bounded);
  if(!hit)return;
  renderer.draw({time:bounded-hit.start,scene:hit.scene,project,assets:new Map([...assets].map(([key,value])=>[key,value.image]))});
  $('caption').textContent=hit.scene.dialogue;
  $('clock').textContent=timeText(bounded)+' / '+timeText(duration());
  $('scrub').value=bounded;
}
function selectScene(index){stop();selected=Math.min(Math.max(index,0),project.scenes.length-1);castIndex=0;position=sceneStart(selected);refresh();}
function galleryPreview(target,template){
 const canvas=document.createElement('canvas');canvas.width=144;canvas.height=81;canvas.setAttribute('aria-hidden','true');
 const thumbnail=createRenderer(canvas,{forceCanvas2D:true});try{thumbnail.draw({time:.6,scene:template.scenes[0],project:template,assets:new Map()});}finally{thumbnail.dispose();}target.prepend(canvas);
}
function refreshTemplates(){const panel=$('templates');panel.replaceChildren(...templates.map(([title,background,preset,assetId,dialogue,effect])=>{
 const template=defaultProject();template.title=title;template.preset=preset;Object.assign(template.scenes[0],{background,dialogue,effect});template.scenes[0].cast[0].assetId=assetId;
 const tile=button(title,()=>{if(!confirm('Load this editable template? Unsaved changes will be discarded.'))return;project=clone(template);selectScene(0);scheduleAutosave();status('Remix template loaded. Edit freely, then save or export.');});
 const preview=clone(template);preview.scenes[0].dialogue='';galleryPreview(tile,preview);return tile;
}));}
function refreshGallery(){const gallery=$('gallery');gallery.replaceChildren();for(const [assetId,label] of [...builtin,...[...assets].map(([key,value])=>[key,value.name])]){
 const b=button(label,()=>{if(current().cast.length>=3)return status('This scene already has three characters. Remove one before adding another.');current().cast.push({id:id(),assetId,x:current().cast.length===0?.46:.7,y:.83,scale:1,flip:false});if(!current().speaker)current().speaker=current().cast[0].id;castIndex=current().cast.length-1;refresh();scheduleAutosave();});
 if(assets.has(assetId)){const img=document.createElement('canvas');img.width=80;img.height=80;img.setAttribute('aria-hidden','true');const source=assets.get(assetId).image,scale=Math.min(80/source.width,80/source.height);img.getContext('2d').drawImage(source,(80-source.width*scale)/2,(80-source.height*scale)/2,source.width*scale,source.height*scale);b.prepend(img);}else{const sample=defaultProject();sample.scenes[0].cast[0].assetId=assetId;sample.scenes[0].cast[0].scale=1.2;galleryPreview(b,sample);}
 gallery.append(b);
}}
function refreshVoices(){const name=current().voice.name;$('voice').replaceChildren(option('No voice selected',''));for(const voice of voiceChoices)$('voice').append(option(voice.name+' ('+voice.lang+')',voice.name));if(name&&!voiceChoices.some(v=>v.name===name))$('voice').append(option(name+' (not yet checked)',name));set('voice',name);}
function refresh(){
  resize();set('title',project.title);set('aspect',project.aspect);set('preset',project.preset);const s=current();if(!s)return;
  for(const key of ['duration','background','layout','dialogue','bubble','sticker','effect'])set(key,s[key]);
  set('voice-rate',s.voice.rate);set('voice-pitch',s.voice.pitch);refreshVoices();
  $('scrub').max=duration();const cast=$('cast-list');cast.replaceChildren();
  s.cast.forEach((member,index)=>cast.append(button(nameOf(member.assetId),()=>{castIndex=index;refresh();},index===castIndex)));
  $('speaker').replaceChildren(option('No speaker',''),...s.cast.map(member=>option(nameOf(member.assetId),member.id)));set('speaker',s.speaker);
  const member=s.cast[castIndex];$('cast-controls').hidden=!member;if(member){set('cast-x',member.x);set('cast-y',member.y);set('cast-scale',member.scale);$('cast-flip').checked=member.flip;}
  const list=$('scenes');list.replaceChildren(...project.scenes.map((scene,index)=>button(String(index+1).padStart(2,'0')+' · '+scene.duration+'s',()=>selectScene(index),selected===index)));
  $('remove-scene').disabled=project.scenes.length===1;$('move-left').disabled=selected===0;$('move-right').disabled=selected===project.scenes.length-1;
  position=Math.max(sceneStart(selected),Math.min(position,sceneStart(selected)+s.duration-.001));drawAt(position);
}
let autosaveTimer=0,autosaveGeneration=0,localWrites=Promise.resolve();
function disableAutosave(){autosaveGeneration++;clearTimeout(autosaveTimer);autosaveTimer=0;$('autosave').checked=false;$('autosave-status').textContent='Auto-save is off.';}
function scheduleAutosave(){
 if(!$('autosave').checked)return;
 clearTimeout(autosaveTimer);
 const generation=++autosaveGeneration;let snapshot;
 try{snapshot=clone(validateProject(project));}catch{ $('autosave-status').textContent='Correct invalid fields before saving.';return;}
 $('autosave-status').textContent='Saving local draft…';
 autosaveTimer=setTimeout(()=>{localWrites=localWrites.catch(()=>{}).then(async()=>{if(generation!==autosaveGeneration||!$('autosave').checked)return;await saveDraft(snapshot);if(generation===autosaveGeneration)$('autosave-status').textContent='Auto-saved on this device.';}).catch(error=>{$('autosave-status').textContent='Local auto-save failed. Use Save on device or download JSON.';});},450);
}
$('autosave').addEventListener('change',()=>{if($('autosave').checked)scheduleAutosave();else disableAutosave();});
function mutate(fn,rerender=true){stop();try{fn();if(rerender)refresh();else drawAt(position);scheduleAutosave();}catch(error){fail(error);}}
function bindChange(name,fn,rerender=true){$(name).addEventListener('change',event=>mutate(()=>fn(event.target),rerender));}
bindChange('title',el=>project.title=el.value.trim()||'Untitled project');
bindChange('aspect',el=>project.aspect=el.value);
bindChange('preset',el=>project.preset=el.value);
for(const name of ['background','layout','dialogue','bubble','sticker','effect','speaker'])bindChange(name,el=>current()[name]=el.value);
bindChange('duration',el=>{const value=Math.max(1,Math.min(30,Math.round(Number(el.value)||1)));if(duration()-current().duration+value>60){status('This editor supports a maximum of 60 seconds. Shorten another scene.');return;}current().duration=value;});
for(const name of ['x','y','scale'])bindChange('cast-'+name,el=>{if(current().cast[castIndex])current().cast[castIndex][name]=Number(el.value);});
bindChange('cast-flip',el=>{if(current().cast[castIndex])current().cast[castIndex].flip=el.checked;});
bindChange('voice',el=>current().voice.name=el.value);
bindChange('voice-rate',el=>current().voice.rate=Number(el.value));
bindChange('voice-pitch',el=>current().voice.pitch=Number(el.value));
$('cast-remove').addEventListener('click',()=>mutate(()=>{const [removed]=current().cast.splice(castIndex,1);if(removed?.id===current().speaker)current().speaker=current().cast[0]?.id??'';castIndex=0;}));
function addScene(duplicate){mutate(()=>{const remaining=60-duration();if(remaining<1){status('The project is at its 60-second limit.');return;}const scene=clone(duplicate?current():defaultProject().scenes[0]);scene.id=id();scene.duration=Math.min(scene.duration,remaining);if(!duplicate)scene.dialogue='';project.scenes.splice(selected+1,0,scene);selected++;castIndex=0;position=sceneStart(selected);});}
$('add-scene').addEventListener('click',()=>addScene(false));$('duplicate-scene').addEventListener('click',()=>addScene(true));
$('remove-scene').addEventListener('click',()=>mutate(()=>{if(project.scenes.length>1){project.scenes.splice(selected,1);selected=Math.min(selected,project.scenes.length-1);castIndex=0;position=sceneStart(selected);}}));
function move(delta){mutate(()=>{const dest=selected+delta;if(dest<0||dest>=project.scenes.length)return;[project.scenes[selected],project.scenes[dest]]=[project.scenes[dest],project.scenes[selected]];selected=dest;position=sceneStart(selected);});}
$('move-left').addEventListener('click',()=>move(-1));$('move-right').addEventListener('click',()=>move(1));
$('play').addEventListener('click',()=>{if(recording)return;stop();if(position>=duration()-.1)position=0;started=performance.now()-position*1000;$('play').disabled=true;function tick(now){position=Math.min(duration(),(now-started)/1000);drawAt(position);if(position<duration())raf=requestAnimationFrame(tick);else stop();}raf=requestAnimationFrame(tick);});
$('pause').addEventListener('click',stop);$('restart').addEventListener('click',()=>{stop();position=0;drawAt(0);});
$('scrub').addEventListener('input',()=>{if(recording)return;stop();position=Number($('scrub').value);drawAt(position);});
$('voices-load').addEventListener('click',()=>{voiceChoices=voices.listVoices();refreshVoices();status(voiceChoices.length?voiceChoices.length+' local voices available.':'No verified local voices available on this device. Try an authorized audio recording.');});
$('voice-preview').addEventListener('click',()=>{if(!current().voice.name){status('Find device voices and choose one first.');return;}const result=voices.speak({text:current().dialogue,voice:current().voice},{onStart:()=>status('Playing device-local speech preview.'),onEnd:()=>status('Voice preview complete.'),onError:()=>status('The selected local voice could not play.')});if(!result.ok)status(result.reason);});
$('voice-stop').addEventListener('click',()=>{voices.cancel();status('Voice preview stopped.');});
$('asset-add').addEventListener('click',async()=>{try{const file=$('asset-file').files[0];if(!file)throw Error('Choose an image first.');const value=await saveAsset(file,{keyMode:$('asset-key').value,name:$('asset-name').value.trim()||file.name,rightsConfirmed:$('asset-rights').checked});assets.set(value.id,value);refreshGallery();$('asset-file').value='';$('asset-name').value='';$('asset-rights').checked=false;status('Artwork saved locally. Choose the character from your library.');}catch(error){fail(error);}});
$('save').addEventListener('click',async()=>{try{await localWrites;await saveDraft(project);status('Project saved on this device. No data was uploaded.');}catch(error){fail(error);}});
$('reset').addEventListener('click',()=>{if(!confirm('Start a new project? Unsaved changes will be discarded.'))return;stop();project=defaultProject();selectScene(0);scheduleAutosave();status('New project started. Save explicitly or enable local auto-save to replace your previous draft.');});
$('wipe').addEventListener('click',async()=>{if(!confirm('Delete your saved project and imported artwork from this device?'))return;try{disableAutosave();await localWrites;await clearDraft();await clearAssets();for(const value of assets.values())value.image.close?.();assets=await loadAssets();refreshGallery();project=defaultProject();selectScene(0);status('Local project and imported artwork deleted.');}catch(error){fail(error);}});
$('project-download').addEventListener('click',()=>{try{download(slug()+'.json',exportProject(project),'application/json');status('Project JSON downloaded. Imported images remain separate.');}catch(error){fail(error);}});
$('project-file').addEventListener('change',async()=>{try{const file=$('project-file').files[0];if(!file)return;if(file.size>1024*1024)throw Error('Project file is too large.');const next=importProject(await file.text(),assets);if(next.scenes.reduce((n,s)=>n+s.duration,0)>60)throw Error('This workspace supports up to 60 seconds.');project=next;selectScene(0);scheduleAutosave();status('Project imported locally.');}catch(error){fail(error);}finally{$('project-file').value='';}});
$('vtt').addEventListener('click',()=>{try{const captions=clone(project);for(const scene of captions.scenes){const actor=scene.cast.find(member=>member.id===scene.speaker);scene.speaker=actor?nameOf(actor.assetId):'';}download(slug()+'.vtt',buildVtt(captions),'text/vtt');status('Authored dialogue captions downloaded.');}catch(error){fail(error);}});
function clearVideo(){if(outputUrl)URL.revokeObjectURL(outputUrl);outputUrl='';$('result').removeAttribute('src');$('result').load();$('result').hidden=true;$('video-download').removeAttribute('href');$('video-download').hidden=true;}
$('render').addEventListener('click',async()=>{if(recording)return;let disabled=[];try{validateProject(project);const missing=missingAssetIds(project,assets);if(missing.length)throw Error('Restore missing local artwork before rendering.');if(duration()>60)throw Error('Maximum project duration is 60 seconds.');const audioFile=$('audio-file').files[0];if(audioFile&&!$('audio-rights').checked)throw Error('Confirm permission to use the complete audio file.');const enableEffects=$('effects').checked;if(!audioFile&&!enableEffects&&!$('silent-confirm').checked)throw Error('Add authorized audio or explicitly confirm a silent export.');stop();voices.cancel();clearVideo();recording=new AbortController();disabled=[...document.querySelectorAll('.workspace button,.workspace input,.workspace select,.workspace textarea,.output input,#render,#vtt')].filter(el=>!el.disabled);disabled.forEach(el=>el.disabled=true);$('cancel').disabled=false;$('progress').value=0;$('export-status').textContent='Rendering in real time. Keep this tab visible.';
const result=await recordProject({canvas:$('stage'),project:clone(project),drawAt,audioFile,enableEffects,silentConfirmed:$('silent-confirm').checked,onProgress:value=>$('progress').value=value,signal:recording.signal});outputUrl=URL.createObjectURL(result.blob);$('result').src=outputUrl;$('result').hidden=false;const link=$('video-download');link.href=outputUrl;link.download=slug()+(result.mime.startsWith('video/mp4')?'.mp4':'.webm');link.textContent='Download '+(result.mime.startsWith('video/mp4')?'MP4':'WebM')+' video';link.hidden=false;$('export-status').textContent='Export ready: '+result.duration+' seconds · '+(audioFile?(enableEffects?'your supplied audio + effects':'your supplied audio'):(enableEffects?'sound effects only':'intentionally silent'))+'. Review the full playback before sharing.';$('progress').value=1;}catch(error){$('export-status').textContent=error instanceof Error?error.message:String(error);}finally{disabled.forEach(el=>el.disabled=false);recording=null;$('cancel').disabled=true;if(renderer)refresh();}});
$('cancel').addEventListener('click',()=>recording?.abort());
window.addEventListener('pagehide',()=>{clearTimeout(autosaveTimer);stop();voices.cancel();recording?.abort();if(outputUrl)URL.revokeObjectURL(outputUrl);renderer?.dispose();for(const value of assets.values())value.image.close?.();});
async function init(){
 try{renderer=createRenderer($('stage'));$('render-mode').textContent=renderer.mode;try{assets=await loadAssets();const saved=await loadDraft();if(saved){project=saved;if(duration()>60||missingAssetIds(project,assets).length)throw Error('Saved project exceeds the supported duration or references missing artwork.');}}catch(error){project=defaultProject();status('Local storage unavailable or draft incomplete. You can still create and export in this session.');}
 refreshTemplates();refreshGallery();refresh();if($('status').textContent==='Loading your workspace…')status('Ready. Playback is rendered on your device. Save explicitly to keep a draft.');}catch(error){fail(error);}
}
init();
