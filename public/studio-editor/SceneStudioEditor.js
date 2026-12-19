(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const schema=window.LityfiedSceneSchema;
 const stages=['background','character','foreground'];
 const audioChannels=['voice','score'];
 const audioNames={voice:'Narration',score:'Music / score'};
 const audioEls={voice:$('voice-audio'),score:$('score-audio')};
 const audioSlot={};
 const profileKey='lityfied.scene-studio.saved.v1';
 let mediaVersion=0;
 const labels={background:'Background architecture',character:'Midground character',foreground:'Foreground embers / FX'};
 const defaults={background:.1,character:.6,foreground:.9};
 const samples=['/universe/studio-front/hero-studio.webp','/universe/studio-front/detail-studio.webp'];
 const preset=[
  ['The Signal Awakens','Before you ever chose a name, a script was written for you. What to fear. What to chase. Where the walls end.',6000,'push','gold',false,false,'hum',0],
  ['The Signal Awakens','Most never hear the hum beneath the noise. Until the day the code glitches.',6000,'push','gold',false,false,'hum',0],
  ['Breaking The Programming','Every illusion requires your permission to survive. Question the screen—and the architecture begins to fracture.',5000,'shake','magenta',true,true,'fracture',1],
  ['Breaking The Programming','Welcome to the Illumination Continuum. You are no longer the program. You are the Architect.',6000,'shake','magenta',true,true,'fracture',1],
  ['The Lantern Beyond the Gate','The seventh door opens onto an empty room—and a single lantern on the floor. No one is required to walk the path you chose.',7000,'pull','gold',false,false,'chord',0],
  ['The Lantern Beyond the Gate','LITYFIED PRESENTS: THE PROGRAMMING — ENTER THE UNIVERSE.',4000,'pull','gold',false,false,'chord',0]
 ];
 let sequenceName='The Programming';
 let snap=0;
 const make=(over={})=>({id:'beat-'+(++snap),title:'New beat',text:'',duration:6000,camera:'none',rim:'gold',grain:true,lighting:true,stepped:false,impact:false,cue:'none',depth:{...defaults},preview:{},...over});
 let beats=preset.map(([title,text,duration,camera,rim,stepped,impact,cue,sample])=>make({title,text,duration,camera,rim,stepped,impact,cue,sample}));
 let selected=0,running=false,t0=0,raf=0,lastBucket=-1,heard=-1,px=0,py=0,dragged=null,engine=null,wantedSound=false,audioRev=0,gain=null,osc=null,osc2=null,notes=new Set();
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const slots={};
 const stage=$('stage'),caption=$('stage-caption'),current=() => beats[selected];
 const total=()=>beats.reduce((t,b)=>t+b.duration,0);
 const ms=t=>{const s=Math.max(0,Math.ceil(t/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
 const ranges=()=>{let start=0;return beats.map(b=>{const a=start;start+=b.duration;return [a,start];});};
 function announce(m){$('feedback').textContent=m;}
 function el(tag,attrs={},txt){
  const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  if(txt!==undefined)e.textContent=txt;return e;
 }
 const isAudio=url=>schema.isAudioPath(url);
 const currentCueText=b=>b.cueSource??(b.captions??[]).map(c=>[c.start/1000,c.end/1000,c.text].join(' | ')).join('\n');
 function parseCues(source,duration){
  const result=[];let prev=0;
  for(const [i,line] of source.split(/\r?\n/).entries()){
   if(!line.trim())continue;
   const m=line.match(/^\s*(\d+(?:\.\d{1,3})?)\s*\|\s*(\d+(?:\.\d{1,3})?)\s*\|\s*(.+?)\s*$/);
   if(!m)throw Error('Line '+(i+1)+': enter Start | End | Caption using seconds.');
   const [start,end]=m.slice(1,3).map(v=>Math.round(Number(v)*1000));
   if(start<prev||!(end>start)||end>duration||m[3].length>1200)throw Error('Line '+(i+1)+': cues must stay in order, not overlap, and fit within this beat.');
   prev=end;result.push({start,end,text:m[3]});
   if(result.length>100)throw Error('Use at most 100 timed captions per beat.');
  }
  return result;
 }
 function renderCueStatus(){
  const data=$('caption-cues'),status=$('caption-cues-status');
  try{const lines=parseCues(currentCueText(current()),current().duration);data.setAttribute('aria-invalid','false');status.textContent=lines.length+' timed '+(lines.length===1?'cue':'cues');}
  catch(e){data.setAttribute('aria-invalid','true');status.textContent=e.message;}
 }
 function renderAudioSlots(){
  const b=current();
  for(const ch of audioChannels){
   const x=audioSlot[ch];x.path.value=b[ch]??'';renderAudioStatus(ch);
  }
 }
 function renderAudioStatus(ch){
  const b=current(),x=audioSlot[ch],registered=b[ch];
  const ok=!registered||isAudio(registered);
  x.path.setAttribute('aria-invalid',String(!ok));
  x.status.textContent=!ok?'Use a /media/audio/ MP3, WAV, M4A or Ogg site path.':b.preview[ch]?
   'Local preview: '+b.preview[ch].name+(registered?' · site path saved':' · file not exported'):
   registered?'Registered site path · not included in the standalone editor.':'No '+audioNames[ch].toLowerCase()+' file.';
 }
 async function loadAudio(file,ch){
  if(!file)return;
  const b=current(),request=Symbol();(b.audioReq??={})[ch]=request;
  if(!/\.(mp3|wav|m4a|ogg)$/i.test(file.name)||file.size<8||file.size>40*1024*1024){announce('Choose a WAV, MP3, M4A or Ogg audio file up to 40 MiB.');return;}
  const sig=new Uint8Array(await file.slice(0,12).arrayBuffer()), ascii=(a,n)=>String.fromCharCode(...sig.slice(a,a+n));
  if(!(ascii(0,3)==='ID3'||(sig[0]===255&&(sig[1]&224)===224)||ascii(0,4)==='OggS'||(ascii(0,4)==='RIFF'&&ascii(8,4)==='WAVE')||ascii(4,4)==='ftyp')){
   announce('That file does not look like one of the supported audio formats.');return;
  }
  if(!beats.includes(b)||b.audioReq[ch]!==request)return;
  stop();dropPreview(b,ch);b.preview[ch]={url:URL.createObjectURL(file),name:file.name};
  if(b===current())renderAudioStatus(ch);
  announce(audioNames[ch]+' loaded locally. Enable Sound and play to verify the mix.');
 }
 function initAudioSlots(){
  for(const ch of audioChannels){
   const outer=el('div',{class:'audio-slot','data-audio':ch});
   const file=el('input',{type:'file',accept:'.mp3,.wav,.m4a,.ogg,audio/mpeg,audio/wav,audio/mp4,audio/ogg','aria-label':'Choose '+audioNames[ch].toLowerCase()+' audio'});
   const choose=el('label',{},audioNames[ch]+' file');choose.append(file);
   const link=el('input',{type:'text',maxlength:'240',placeholder:'/media/audio/episode-'+ch+'.wav',autocomplete:'off','aria-label':audioNames[ch]+' site path'});
   const path=el('label',{},'Registered site path');path.append(link);
   const erase=el('button',{type:'button','aria-label':'Clear '+audioNames[ch].toLowerCase()},'Clear');
   const state=el('p',{});
   outer.append(choose,path,erase,state);$('audio-slots').append(outer);
   audioSlot[ch]={path:link,status:state};
   file.addEventListener('change',()=>{loadAudio(file.files[0],ch).catch(()=>announce('Local audio file could not be opened.'));file.value='';});
   link.addEventListener('input',()=>{stop(false);current()[ch]=link.value.trim();renderAudioStatus(ch);refreshExport();});
   erase.addEventListener('click',()=>{const b=current();stop(false);if(b.audioReq)delete b.audioReq[ch];dropPreview(b,ch); delete b[ch];renderAudioSlots();refreshExport();});
  }
 }
 const isAsset=p=>schema?.isAssetPath(p)??(/^\/(?:media|universe)\/(?:[a-z0-9_-]+\/)*[a-z0-9][a-z0-9_.-]*\.(?:png|webp|jpe?g)$/i.test(p)&&!p.includes('..'));
 function safeRelative(url){return typeof url==='string'&&isAsset(url)?(window.LityfiedLocalPreviewAssets?.[url]||'.'+url):'';}
 function dropPreview(b,role){
  if(b.preview[role]?.url)URL.revokeObjectURL(b.preview[role].url);
  delete b.preview[role];
 }
 async function loadLocal(file,role){
  if(!file)return;
  const b=current();
  if(!/\.(png|webp|jpe?g)$/i.test(file.name)||file.size>24*1024*1024){
   announce('Use a PNG, WebP or JPEG of 24 MiB or less.');return;
  }
  const head=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const png=head[0]===137&&head[1]===80&&head[2]===78&&head[3]===71;
  const jpeg=head[0]===255&&head[1]===216&&head[2]===255;
  const webp=String.fromCharCode(...head.slice(0,4))==='RIFF'&&String.fromCharCode(...head.slice(8,12))==='WEBP';
  if(!png&&!jpeg&&!webp){announce('That file is not a readable PNG, WebP or JPEG.');return;}
  const url=URL.createObjectURL(file);
  const view=new Image();view.src=url;
  try{
   await view.decode();
   if(!beats.includes(b)||view.naturalWidth<1||view.naturalHeight<1||view.naturalWidth*view.naturalHeight>42000000)throw Error();
  }catch{URL.revokeObjectURL(url);announce('That image could not be decoded or exceeds 42 megapixels.');return;}
  dropPreview(b,role); b.preview[role]={url,name:file.name};
  if(b===current()){renderLayers();paintStatic();}
  announce(file.name+' loaded for local preview. Enter its eventual site path if you want the artwork in the export.');
 }
 for(const role of stages){
  const outer=el('div',{class:'slot','data-role':role});
  const heading=el('div',{class:'slot-head'}),clear=el('button',{type:'button',class:'clear','aria-label':'Clear '+labels[role]},'Clear');
  heading.append(el('strong',{},labels[role]),clear);
  const f=el('input',{type:'file',accept:'.png,.webp,.jpg,.jpeg,image/png,image/webp,image/jpeg','aria-label':'Choose '+labels[role]+' image'});
  f.addEventListener('change',()=>{loadLocal(f.files[0],role).catch(()=>announce('Image preview could not be opened.'));f.value='';});
  const path=el('input',{type:'text',maxlength:'300',placeholder:'/media/episode/my-layer.webp',autocomplete:'off','aria-label':labels[role]+' site path'});
  const pathLabel=el('label',{},'Final site path');pathLabel.append(path);
  const depth=el('input',{type:'range',min:'0',max:'1',step:'.01','aria-label':labels[role]+' depth'});
  const depthText=el('output'),depthLabel=el('label',{class:'depth'},'Depth');depthLabel.append(depth,depthText);
  const status=el('p',{class:'slot-status'});
  outer.append(heading,f,pathLabel,depthLabel,status);$('layer-slots').append(outer);
  slots[role]={path,depth,depthText,status};
  for(const n of ['dragenter','dragover'])outer.addEventListener(n,e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();outer.dataset.hover='true';}});
  outer.addEventListener('dragleave',e=>{if(!outer.contains(e.relatedTarget))delete outer.dataset.hover;});
  outer.addEventListener('drop',e=>{e.preventDefault();delete outer.dataset.hover;loadLocal(e.dataTransfer.files[0],role).catch(()=>announce('Image preview could not be opened.'));});
  path.addEventListener('input',()=>{current()[role]=path.value.trim();const good=!current()[role]||isAsset(current()[role]);path.setCustomValidity(good?'':'Use a local /media/ or /universe/ image path.');path.setAttribute('aria-invalid',String(!good));renderLayerStatus(role); if(good)paintStatic();refreshExport();});
  depth.addEventListener('input',()=>{current().depth[role]=Number(depth.value);depthText.value=Number(depth.value).toFixed(2);paintStatic();refreshExport();});
  clear.addEventListener('click',()=>{dropPreview(current(),role);delete current()[role];if(role==='background')delete current().sample;renderLayers();paintStatic();refreshExport();announce(labels[role]+' cleared.');});
 }
 function renderLayerStatus(role){
  const b=current(),s=slots[role];
  s.status.textContent=b[role]&&!isAsset(b[role])?'Path is not valid; fix before exporting.':
   b.preview[role]?('Preview: '+b.preview[role].name+(b[role]?' · site path saved':' · preview file is not exported')) :
   b[role]?'Uses the registered site path.':role==='background'&&Number.isInteger(b.sample)?'Starter illustration · not exported.':'No asset yet.';
 }
 function renderLayers(){
  const b=current();$('layer-beat').textContent='Beat '+(selected+1);
  for(const role of stages){
   const s=slots[role];s.path.value=b[role]??'';const good=!b[role]||isAsset(b[role]);s.path.setCustomValidity(good?'':'Use a local /media/ or /universe/ image path.');s.path.setAttribute('aria-invalid',String(!good));
   s.depth.value=b.depth[role];s.depthText.value=b.depth[role].toFixed(2);renderLayerStatus(role);
  }
 }
 function frame(b,offset=0,playing=false){
  const safeMotion=!motion.matches;
  const t=playing?Math.max(0,offset):0, part=t/b.duration, quick=b.camera==='shake'&&t<170&&playing&&safeMotion;
  stage.dataset.rim=b.lighting?b.rim:'off';stage.dataset.grain=b.grain?'on':'off';
  stage.style.setProperty('--zoom',String(!safeMotion?1:b.camera==='push'?1.02+part*.13:b.camera==='pull'?1.17-part*.15:1.05));
  stage.style.setProperty('--jiggle',quick?(Math.sin(t/18)*(1-t/170)*7).toFixed(1)+'px':'0px');
  stage.style.setProperty('--impact',b.impact&&safeMotion&&playing&&t<140?String(.64*(1-t/140)):'0');
  stage.style.setProperty('--x',safeMotion?px.toFixed(1)+'px':'0px');stage.style.setProperty('--y',safeMotion?py.toFixed(1)+'px':'0px');
  for(const role of stages){
   const layer=$('visual-'+role), source=b.preview[role]?.url||safeRelative(b[role])||(role==='background'&&Number.isInteger(b.sample)?safeRelative(samples[b.sample]):'');
   layer.parentElement.style.setProperty('--depth',String(b.depth[role]));
   if(!source){if(layer.hasAttribute('src'))layer.removeAttribute('src');layer.hidden=true;}
   else if(layer.getAttribute('src')!==source){layer.hidden=true;layer.onload=()=>{if(layer.getAttribute('src')===source)layer.hidden=false;};layer.onerror=()=>{layer.hidden=true;};layer.src=source;if(layer.complete&&layer.naturalWidth)layer.hidden=false;}
  }
  $('stage-title').textContent=b.title;
  const count=playing&&safeMotion?Math.ceil(b.text.length*Math.min(1,.12+t/Math.min(2400,b.duration*.54))):b.text.length;
  const cues=captionTrack(b);
  caption.textContent=playing&&cues.length ? (cues.find(q=>t>=q.start&&t<q.end)?.text??'') : b.text.slice(0,count);
 }
 function captionTrack(b){try{return parseCues(currentCueText(b),b.duration);}catch{return [];} }
 function paintStatic(){if(!running)frame(current());}
 stage.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||motion.matches)return;const r=stage.getBoundingClientRect();px=((e.clientX-r.left)/r.width-.5)*24;py=((e.clientY-r.top)/r.height-.5)*14;paintStatic();});
 stage.addEventListener('pointerleave',()=>{px=0;py=0;paintStatic();});
 motion.addEventListener?.('change',()=>{lastBucket=-1;paintStatic();});
 function renderTimeline(){
  const list=$('timeline'),rs=ranges();list.replaceChildren();
  beats.forEach((b,i)=>{
   const li=el('li'),btn=el('button',{type:'button',class:'cue-button','aria-current':String(i===selected),draggable:'true','data-id':b.id});
   btn.append(el('small',{},String(i+1).padStart(2,'0')+' · '+ms(rs[i][0])+'–'+ms(rs[i][1])),el('span',{},b.title||'Untitled beat'));
   btn.addEventListener('click',()=>choose(i,true));
   btn.addEventListener('dragstart',e=>{dragged=b.id;e.dataTransfer.setData('text/plain',b.id);e.dataTransfer.effectAllowed='move';});
   btn.addEventListener('dragend',()=>{dragged=null;});
   btn.addEventListener('dragover',e=>{if(dragged)e.preventDefault();});
   btn.addEventListener('drop',e=>{if(!dragged)return;e.preventDefault();move(beats.findIndex(x=>x.id===dragged),i);dragged=null;});
   li.append(btn);list.append(li);
  });
  $('total').textContent=beats.length+' beats · '+ms(total());
  $('up').disabled=selected===0;$('down').disabled=selected===beats.length-1;
  $('remove').disabled=beats.length<=1;
 }
 function renderInspector(){
  const b=current();
  $('beat-title').value=b.title;$('duration').value=b.duration/1000;$('camera-preset').value=b.camera;
  $('rim').value=b.lighting?b.rim:'off';$('cue').value=b.cue??'none';$('caption').value=b.text;
  $('grain').checked=b.grain;$('twos').checked=b.stepped;$('impact').checked=b.impact;
  $('caption-cues').value=currentCueText(b);renderCueStatus();renderAudioSlots();
 }
 function currentStatus(b,i){$('live-beat').textContent='Beat '+(i+1)+' of '+beats.length+': '+(b.title||'Untitled beat')+(b.text?' · '+b.text:'');}
 function sync(){
  $('episode-title').value=sequenceName;renderTimeline();renderInspector();renderLayers();paintStatic();refreshExport();
  currentStatus(current(),selected);
  if(!running){$('countdown').value=ms(total());$('sequence-progress').value=0;}
 }
 function choose(i,focus=false){stop(false);selected=i;sync();if(focus)$('timeline').querySelector('[aria-current=true]')?.focus();}
 function move(from,to){
  if(from<0||to<0||from===to||to>=beats.length)return;
  stop(false);const [b]=beats.splice(from,1);beats.splice(to,0,b);selected=to;sync();
  $('timeline').querySelector('[aria-current=true]')?.focus();announce('Beat moved to position '+(to+1)+'.');
 }
 $('up').addEventListener('click',()=>move(selected,selected-1));$('down').addEventListener('click',()=>move(selected,selected+1));
 $('add').addEventListener('click',()=>{if(beats.length>=60){announce('This editor supports up to 60 beats per episode.');return;}stop(false);beats.splice(selected+1,0,make());selected++;sync();$('beat-title').focus();announce('Beat added.');});
 $('remove').addEventListener('click',()=>{if(beats.length<=1)return;stop(false);const [b]=beats.splice(selected,1);[...stages,...audioChannels].forEach(role=>dropPreview(b,role));selected=Math.min(selected,beats.length-1);sync();$('timeline').querySelector('[aria-current=true]')?.focus();announce('Beat removed.');});
 const edit=(id,cb,timeline=false)=>$(id).addEventListener('input',()=>{stop(false);cb(current(),$(id));if(timeline)renderTimeline();paintStatic();currentStatus(current(),selected);refreshExport();});
 edit('episode-title',(_,e)=>{sequenceName=e.value;});
 edit('beat-title',(b,e)=>{b.title=e.value;},true);
 edit('duration',(b,e)=>{const n=Number(e.value);if(e.value!==''&&n>=1&&n<=120)b.duration=Math.round(n*1000);renderCueStatus();},true);
 $('duration').addEventListener('change',()=>{$('duration').value=current().duration/1000;});
 edit('camera-preset',(b,e)=>{b.camera=e.value;});
 edit('rim',(b,e)=>{b.lighting=e.value!=='off';if(b.lighting)b.rim=e.value;});
 edit('caption-cues',(b,e)=>{b.cueSource=e.value;renderCueStatus();});
 edit('cue',(b,e)=>{b.cue=e.value;});edit('caption',(b,e)=>{b.text=e.value;});
 for(const [id,key] of [['grain','grain'],['twos','stepped'],['impact','impact']])edit(id,(b,e)=>{b[key]=e.checked;});
 function build(){
  return {version:1,title:sequenceName.trim(),acts:beats.map((b,index)=>{
   const {title,text,duration,camera,rim,grain,lighting,stepped,impact,cue,depth}=b;
   let captions;
   try{captions=parseCues(currentCueText(b),duration);}catch(e){throw Error('Beat '+(index+1)+': '+e.message);}
   return {title:title.trim(),text,duration,camera,rim,grain,lighting,stepped,impact,cue,depth:{...depth},
    ...(captions.length?{captions}:{}),
    ...Object.fromEntries([...stages,...audioChannels].filter(s=>b[s]).map(s=>[s,b[s]]))};
  })};
 }
 function rendered(){
  if(!schema)throw Error('Timeline validation module did not load. Keep the editor files together.');
  return schema.stringify(build());
 }
 function refreshExport(){
  try{$('export-data').value=rendered();}catch(e){$('export-data').value='Not ready to export: '+e.message;}
 }
 function applyProject(value){
  if(value.acts.some(b=>b.duration<1000||b.duration>120000)||value.acts.length>60) throw Error('Editor imports 1–60 beats of 1–120 seconds each.');
  stop(false);for(const b of beats)for(const s of [...stages,...audioChannels])dropPreview(b,s);
  beats=value.acts.map(b=>make({...b,background:b.background||b.image,depth:{...defaults,...b.depth}}));
  sequenceName=value.title;selected=0;sync();
 }
 function setFormat(value){
  $('framing').value=value==='vertical'?'vertical':'wide';$('preview-frame').dataset.format=$('framing').value;
  $('format-label').textContent=$('framing').value==='vertical'?'9:16':'2.39:1';
 }
 $('framing').addEventListener('change',()=>setFormat($('framing').value));
 if(document.fullscreenEnabled&&$('preview-frame').requestFullscreen){
  const button=$('fullscreen-preview');button.hidden=false;
  button.addEventListener('click',()=>{$('preview-frame').requestFullscreen().catch(()=>announce('Fullscreen is unavailable here.'));});
 }
 $('profile-save').addEventListener('click',()=>{
  try{const json=rendered();localStorage.setItem(profileKey,JSON.stringify({source:json,framing:$('framing').value}));announce('Saved to this browser. Reselect any preview-only files when reopening.');}
  catch(e){announce('Project not saved: '+e.message+' Download the JSON to keep your work.');}
 });
 $('profile-restore').addEventListener('click',()=>{
  try{const raw=localStorage.getItem(profileKey);if(!raw)throw Error('No browser save found.');
   const value=JSON.parse(raw);applyProject(schema.parse(value.source));setFormat(value.framing);announce('Restored this browser’s saved project.');
  }catch(e){announce('Nothing restored: '+e.message);}
 });
 function fallbackCopy(data){
  const display=$('export-data');display.parentElement.open=true;display.value=data;display.select();display.setSelectionRange(0,data.length);
  try{return document.execCommand('copy');}catch{return false;}
 }
 $('copy').addEventListener('click',async()=>{
  let output;try{output=rendered();}catch(e){announce(e.message);return;}
  try{await navigator.clipboard.writeText(output);announce('Episode JSON copied.');}
  catch{announce(fallbackCopy(output)?'Episode JSON copied.':'JSON selected. Use your browser’s copy command or Download episode JSON.');}
 });
 $('download').addEventListener('click',()=>{
  try{
   const output=rendered(),url=URL.createObjectURL(new Blob([output+'\n'],{type:'application/json'})),a=el('a',{href:url,download:'episode-export.json'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);announce('Episode JSON downloaded. Preview-only files were not exported.');
  }catch(e){announce(e.message);}
 });
 $('import').addEventListener('change',async()=>{
  const file=$('import').files[0];$('import').value='';if(!file)return;
  if(file.size>1024*1024){announce('Import a scene JSON file under 1 MiB.');return;}
  try{
   const value=schema.parse(await file.text());
   applyProject(value);announce('Episode imported. Preview-only files are not part of JSON.');
  }catch(e){announce('Import rejected: '+e.message);}
 });
 function pauseTracks(){
  mediaVersion++;
  for(const el of Object.values(audioEls)){el.pause();el.onloadedmetadata=null;el.onerror=null;el.removeAttribute('src');el.load();}
 }
 function sourceAudio(b,ch){
  if(b.preview[ch]?.url)return b.preview[ch].url;
  // The one-file kit never asks its host for asset paths; disk-selected Blob audio stays private.
  return !window.LityfiedLocalPreviewAssets&&isAudio(b[ch]) ? '.'+b[ch] : '';
 }
 function startTracks(b,index,offset){
  pauseTracks();
  if(!wantedSound||!running||document.hidden)return;
  const attempt=mediaVersion;
  for(const ch of audioChannels){
   const src=sourceAudio(b,ch);if(!src)continue;
   const player=audioEls[ch];player.volume=ch==='voice'?.9:.26;
   player.src=src;
   const seek=()=>{
    if(attempt!==mediaVersion||!running||!wantedSound||heard!==index)return;
    const time=Math.max(offset,t0?performance.now()-t0-ranges()[index][0]:0)/1000;
    if(time >= player.duration){player.pause();return;}
    if(Number.isFinite(time)&&Math.abs(player.currentTime-time)>.07)player.currentTime=time;
   };
   player.onloadedmetadata=seek;
   player.onerror=()=>{if(attempt===mediaVersion&&running)announce(audioNames[ch]+' preview could not play. Check its format or local site path.');};
   player.play().catch(e=>{if(attempt===mediaVersion&&running&&e.name!=='AbortError')announce(audioNames[ch]+' preview could not play: '+e.name+'.');});
  }
 }
 function enterBeat(b,index,offset){
  heard=index;lastBucket=-1;quiet();startTracks(b,index,offset);tone(b,true);currentStatus(b,index);
 }
 function quiet(){
  if(!engine)return;
  for(const note of notes){try{note.stop();}catch{}}notes.clear();
  if(gain){const t=engine.currentTime;gain.gain.cancelScheduledValues(t);gain.gain.setTargetAtTime(0,t,.04);}
 }
 function tone(b,hit=false){
  if(!engine||!wantedSound||!running||engine.state!=='running'||!gain||document.hidden||b.cue==='none'||sourceAudio(b,'score'))return;
  const now=engine.currentTime,fracture=b.cue==='fracture',warm=b.cue==='chord';
  gain.gain.cancelScheduledValues(now);gain.gain.setTargetAtTime(.045,now,.16);
  osc.frequency.setTargetAtTime(warm?55:fracture?45:42,now,.10);
  osc2.frequency.setTargetAtTime(warm?82.407:fracture?69:63,now,.13);
  if(hit&&fracture&&!motion.matches){
   const pulse=engine.createOscillator(),vol=engine.createGain();
   pulse.frequency.setValueAtTime(99,now);pulse.frequency.exponentialRampToValueAtTime(38,now+.25);
   vol.gain.value=.055;vol.gain.exponentialRampToValueAtTime(.0001,now+.32);
   pulse.connect(vol).connect(engine.destination);notes.add(pulse);
   pulse.onended=()=>{notes.delete(pulse);pulse.disconnect();vol.disconnect();};pulse.start();pulse.stop(now+.34);
  }
 }
 $('sound').addEventListener('click',async()=>{
  const requested=++audioRev;
  if(wantedSound){wantedSound=false;pauseTracks();quiet();engine?.suspend().catch(()=>{});}
  else try{
   if(!engine){const AC=window.AudioContext||window.webkitAudioContext;engine=new AC();gain=engine.createGain();gain.gain.value=0;gain.connect(engine.destination);
    osc=engine.createOscillator();osc2=engine.createOscillator();const harmony=engine.createGain();harmony.gain.value=.4;osc.connect(gain);osc2.connect(harmony).connect(gain);osc.start();osc2.start();}
   await engine.resume();
   if(requested!==audioRev)return;
   wantedSound=true;if(running&&heard>=0){startTracks(beats[heard],heard,Math.max(0,performance.now()-t0-ranges()[heard][0]));tone(beats[heard]);}
  }catch{wantedSound=false;announce('Ambient audio unavailable; text and preview still work.');}
  $('sound').setAttribute('aria-pressed',String(wantedSound));$('sound').textContent=wantedSound?'Sound on':'Sound off';
 });
 function stop(reset=true){
  if(!running)return;
  running=false;cancelAnimationFrame(raf);pauseTracks();quiet();$('stop').disabled=true;$('play').disabled=false;
  if(reset){paintStatic();$('countdown').value=ms(total());$('sequence-progress').value=0;currentStatus(current(),selected);}
 }
 function tick(now){
  if(!running)return;
  if(!t0)t0=now;
  const elapsed=now-t0,horizon=total();
  if(elapsed>=horizon){
   stop(false);frame(beats[beats.length-1]);$('countdown').value='0:00';$('sequence-progress').value=1;
   $('live-beat').textContent='Sequence complete. '+beats[beats.length-1].text;return;
  }
  const rs=ranges(),index=rs.findIndex(([,end])=>elapsed<end),b=beats[index],offset=elapsed-rs[index][0];
  if(index!==heard)enterBeat(b,index,offset);
  const bucket=b.stepped&&!motion.matches?Math.floor(offset/(1000/12)):-2;
  if(bucket===-2||bucket!==lastBucket){lastBucket=bucket;frame(b,offset,true);}
  $('countdown').value=ms(horizon-elapsed);$('sequence-progress').value=elapsed/horizon;
  raf=requestAnimationFrame(tick);
 }
 $('play').addEventListener('click',()=>{
  if(running)return;
  t0=performance.now();lastBucket=-1;heard=-1;running=true;$('stop').disabled=false;$('play').disabled=true;enterBeat(beats[0],0,0);raf=requestAnimationFrame(tick);
 });
 $('stop').addEventListener('click',()=>stop(true));
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stop(true);quiet();}});
 window.addEventListener('pagehide',()=>{for(const b of beats)for(const role of [...stages,...audioChannels])dropPreview(b,role);});
 initAudioSlots();setFormat('wide');sync();
})();
