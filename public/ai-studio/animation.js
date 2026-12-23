/** Browser-local storyboard and procedural motion editor. No hosted generation. */
const SCHEMA = 'lityfied-local-animation';
const LIMIT = 120, MAX_SCENES = 12, MAX_IMAGE = 3 * 1024 * 1024, MAX_AUDIO = 12 * 1024 * 1024;
const MAX_PROJECT = 24 * 1024 * 1024;
const THEMES = ['cosmic', 'lantern', 'geometric'];
const MOVES = ['push', 'pan', 'still'];
const LOOKS = ['original','amber','noir','twilight'];
const CAPTION_STYLES = ['classic','cinema','settle'];
const SHAPES = ['16:9', '9:16', '1:1'];
const MIME_IMAGE = /^(image\/(?:png|jpeg|webp))$/i;
const MIME_AUDIO = /^(audio\/(?:mpeg|mp3|wav|x-wav|wave|ogg|webm|aac|mp4|x-m4a|flac))$/i;
const SAFE_DATA = /^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/;
const clip = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0,max);
const number = (v,min,max) => Math.max(min,Math.min(max,Number(v)||min));
const option = (v, xs) => xs.includes(v)?v:xs[0];
const blank = () => ({title:'Untitled original story', caption:'', theme:'cosmic', motion:'push', seconds:5, color:'#cf9d57', image:null});
export function animationDimensions(shape, quality) {
  const q = quality === '1080' ? 1080 : 720, long = Math.round(q*16/9);
  return shape==='9:16'?[q,long]:shape==='1:1'?[q,q]:[long,q];
}
// Render HD only at full native output dimensions. Keep previews smaller.
function hdEligibility(){
  if (typeof matchMedia==='function'&&(matchMedia('(max-width: 730px)').matches||matchMedia('(pointer: coarse) and (max-width: 1024px)').matches)) return 'Small or touch-first viewport';
  if (Number.isFinite(navigator.deviceMemory)&&navigator.deviceMemory<4) return 'Reported device memory below 4 GB';
  return '';
}
// Do not infer an AAC encoder from generic MP4 support. Never drop an
// optional soundtrack to produce a nominal MP4 or rename a WebM file.
export function recordingFormat(preferred,hasAudio,supported){
  const webm=['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm'].find(supported);
  const mp4=(hasAudio?['video/mp4;codecs=avc1,mp4a.40.2','video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4;codecs=avc1.42E01E,mp4a.40.2']:['video/mp4;codecs=avc1','video/mp4;codecs=avc1.640028','video/mp4;codecs=avc1.42E01E']).find(supported);
  if((preferred==='mp4'||preferred==='auto')&&mp4)return {mime:mp4,label:'MP4',ext:'mp4',reason:''};
  if(webm)return {mime:webm,label:'WebM',ext:'webm',reason:(preferred==='mp4'||preferred==='auto')?(hasAudio?'Native H.264/AAC unavailable; soundtrack preserved in WebM.':'Native H.264 MP4 unavailable; WebM selected.'):''};
  if(mp4)return {mime:mp4,label:'MP4',ext:'mp4',reason:'Native WebM unavailable; MP4 selected.'};
  return null;
}
function recordingProfile(requested,format){
  const reason=requested==='1080'?(hdEligibility()||(format.ext==='webm'&&!format.mime.includes('vp8')?'VP8 WebM encoder unavailable':'')):'';
  return {quality:reason?'720':requested,fps:requested==='1080'&&!reason?12:24,reason};
}
export function animationDuration(project){ return project.scenes.reduce((n,s)=>n+s.seconds,0); }
function assert(ok, msg){ if(!ok)throw Error(msg); }
function readData(raw, mime, max, label){
  if(raw==null)return null;
  assert(raw&&typeof raw.name==='string'&&typeof raw.data==='string'&&raw.name.length<=180,label+' is invalid.');
  assert(raw.data.length <= Math.ceil(max*4/3)+150,label+' is too large.');
  const parsed=raw.data.match(SAFE_DATA);
  assert(parsed&&mime.test(parsed[1]),label+' has an unsupported media type.');
  const bytes=Math.floor(parsed[2].length*3/4)-(parsed[2].endsWith('==')?2:parsed[2].endsWith('=')?1:0);
  assert(bytes>0&&bytes<=max,label+' is too large or empty.');
  return {name:clip(raw.name,180),data:raw.data};
}
export function validateAnimationProject(raw){
  assert(raw?.schema===SCHEMA&&raw.version===1,'Unsupported storyboard project file.');
  assert(Array.isArray(raw.scenes)&&raw.scenes.length>=1&&raw.scenes.length<=MAX_SCENES,'Use one to twelve scenes.');
  const p={schema:SCHEMA,version:1,title:clip(raw.title,100)||'Untitled original story',
    shape:option(raw.shape,SHAPES),quality:option(String(raw.quality),['720','1080']),burnCaptions:raw.burnCaptions!==false,look:option(raw.look,LOOKS),captionStyle:option(raw.captionStyle,CAPTION_STYLES),
    scenes:raw.scenes.map((s,i)=>{
      assert(s&&typeof s==='object','Invalid scene '+(i+1));
      assert(Number.isInteger(s.seconds)&&s.seconds>=1&&s.seconds<=20,'Each scene must be 1–20 seconds.');
      return {title:clip(s.title,100),caption:clip(s.caption,240),theme:option(s.theme,THEMES),motion:option(s.motion,MOVES),seconds:s.seconds,
      color:/^#[\da-f]{6}$/i.test(s.color)?s.color:'#cf9d57',image:readData(s.image,MIME_IMAGE,MAX_IMAGE,'Scene '+(i+1)+' image')};
    }), audio:readData(raw.audio,MIME_AUDIO,MAX_AUDIO,'Soundtrack')};
  assert(animationDuration(p)<=LIMIT,'Limit the complete storyboard to two minutes.');
  assert(JSON.stringify(p).length<=MAX_PROJECT,'Project is too large; use smaller images or audio.');
  return p;
}
function example(){
  return validateAnimationProject({schema:SCHEMA,version:1,title:'A light beyond the threshold',shape:'16:9',quality:'720',burnCaptions:true,audio:null,scenes:[
    {...blank(),title:'The threshold',caption:'A quiet light waits beyond the familiar.',theme:'cosmic',seconds:4},
    {...blank(),title:'The choice',caption:'The traveler turns toward a new beginning.',theme:'lantern',motion:'pan',seconds:4},
    {...blank(),title:'A new horizon',caption:'Carry the light forward.',theme:'geometric',seconds:4}
  ]});
}
function timestamp(sec){
  let ms=Math.round(sec*1000),h=Math.floor(ms/3600000);ms%=3600000;
  const m=Math.floor(ms/60000);ms%=60000;const s=Math.floor(ms/1000);ms%=1000;
  return [h,m,s].map(v=>String(v).padStart(2,'0')).join(':')+','+String(ms).padStart(3,'0');
}
export function animationSrt(project){
  let t=0,n=0;return project.scenes.map(s=>{let start=t;t+=s.seconds;let caption=s.caption.trim().split('\n').map(x=>x.trim()).filter(Boolean).join('\n');return caption?++n+'\n'+timestamp(start)+' --> '+timestamp(t)+'\n'+caption+'\n':''}).filter(Boolean).join('\n');
}
function slug(s){return clip(s,100).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'lityfied-animation';}
function make(tag, text, cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
function btn(text, fn, cls='la-btn'){const b=make('button',text,cls);b.type='button';if(fn)b.addEventListener('click',fn);return b;}
function label(text,control){const l=make('label',null,'la-field');l.append(make('span',text),control);return l;}
function sel(values,v,fn){const s=make('select');for(const [value,name] of values){const o=make('option',name);o.value=value;s.append(o);}s.value=v;s.addEventListener('change',()=>fn(s.value));return s;}
function input(type,v,fn){const i=make('input');i.type=type;i.value=v;i.addEventListener('change',()=>fn(i.value));return i;}
function textInput(v,max,fn){const i=input('text',v,fn);i.maxLength=max;return i;}
function download(name,blob){
  const url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function fileToData(file,max,mime){
  assert(file&&mime.test(file.type),'Unsupported media format. Choose PNG/JPEG/WebP or WAV/MP3/Ogg/M4A audio.');
  assert(file.size>0&&file.size<=max,'Media is empty or larger than its permitted limit.');
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Unable to read selected file.'));reader.onload=()=>{try{resolve(readData({name:file.name,data:reader.result},mime,max,'Media'));}catch(e){reject(e);}};reader.readAsDataURL(file);});
}
function toBuffer(data){
  const raw=data.match(SAFE_DATA);assert(raw,'Malformed audio data.');
  const decoded=atob(raw[2]);const arr=new Uint8Array(decoded.length);for(let j=0;j<decoded.length;j++)arr[j]=decoded.charCodeAt(j);return arr.buffer;
}
function decodedImage(data){
  return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{if(im.naturalWidth>8192||im.naturalHeight>8192||!im.naturalWidth||!im.naturalHeight)return reject(Error('Image exceeds 8192 pixels or could not be decoded.'));resolve(im)};im.onerror=()=>reject(Error('Could not decode local image.'));im.src=data;});
}
function wrap(ctx,text,max,maxLines=3){
  const out=[];let line='';
  outer: for(const paragraph of String(text).split('\n')){
    for(const word of paragraph.split(/\s+/)){
      if(!word)continue;
      let candidate=line?line+' '+word:word;
      // A long unbroken string is split if necessary.
      if(ctx.measureText(candidate).width<=max){line=candidate;continue;}
      if(line){out.push(line);line='';if(out.length>=maxLines)break outer;}
      if(ctx.measureText(word).width<=max){line=word;continue;}
      for(const ch of word){if(line&&ctx.measureText(line+ch).width>max){out.push(line);line='';if(out.length>=maxLines)break outer;}line+=ch;}
    }
    if(line){out.push(line);line='';if(out.length>=maxLines)break;}
  }
  if(line&&out.length<maxLines)out.push(line);return out.slice(0,maxLines);
}
function applyCinematicLook(ctx,w,h,look){
  if(look==='original'||!LOOKS.includes(look))return;
  // Two fixed color stops; standard Canvas compositing, no readback or per-pixel
  // resampling. This grades the existing scene, not its text or source file.
  const grade=ctx.createLinearGradient(0,h, w,0);
  const tones=look==='amber'?['rgba(36,54,73,.22)','rgba(235,163,70,.21)']:look==='noir'?['rgba(14,14,25,.40)','rgba(76,83,100,.15)']:['rgba(23,40,82,.29)','rgba(165,82,171,.19)'];
  grade.addColorStop(0,tones[0]);grade.addColorStop(1,tones[1]);
  ctx.save();ctx.globalCompositeOperation='source-over';ctx.fillStyle=grade;ctx.fillRect(0,0,w,h);ctx.restore();
}
function paintFrame(ctx,w,h,project,images,seconds) {
  let base=0,i=0;
  for(;i<project.scenes.length-1;i++){if(seconds<base+project.scenes[i].seconds)break;base+=project.scenes[i].seconds;}
  const scene=project.scenes[i], progress=Math.min(1,Math.max(0,(seconds-base)/scene.seconds));
  const m=Math.min(w,h),t=seconds, theme=scene.theme, color=scene.color, cx=w*.5,cy=h*.46;
  ctx.fillStyle='#080713';ctx.fillRect(0,0,w,h);
  const image=images.get(scene.image?.data);
  if(image){
    let scale=Math.max(w/image.naturalWidth,h/image.naturalHeight)*(scene.motion==='push'?1+.13*progress:1.12);
    let iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
    const offset=scene.motion==='pan'?(progress-.5)*Math.min(iw-w,w*.12):0;
    ctx.drawImage(image,(w-iw)/2+offset,(h-ih)/2,iw,ih);
    ctx.fillStyle='rgba(8,7,19,.30)';ctx.fillRect(0,0,w,h);
  }else{
    const x=cx+(scene.motion==='pan'?(progress-.5)*w*.18:0), glow=ctx.createRadialGradient(x,cy,0,x,cy,m*(.64+progress*.12));
    glow.addColorStop(0,theme==='lantern'?'#794c30':theme==='geometric'?'#4d3266':'#33236a');glow.addColorStop(.6,'#13132e');glow.addColorStop(1,'#070711');
    ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    for(let j=0;j<90;j++){
      const px=(((j*139.3+i*37.3)%1000)/1000*w+(j%3-1)*t*m*.005+w)%w,py=(((j*193.7+39)%1000)/1000*h+(j%2?1:-1)*t*m*.004+h)%h;
      ctx.globalAlpha=.18+.56*(.5+.5*Math.sin(t*.8+j));ctx.fillStyle=j%4?'#d6d4ee':color;
      ctx.beginPath();ctx.arc(px,py,m*(j%5===0?.0027:.0012),0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;ctx.strokeStyle=color;ctx.lineWidth=Math.max(2,m*.0025);
    const radius=m*(.1+(scene.motion==='push'?progress*.03:0));
    if(theme==='lantern'){
      ctx.save();ctx.translate(x,cy);ctx.shadowColor=color;ctx.shadowBlur=m*.045;
      ctx.strokeRect(-radius*.38,-radius*.65,radius*.76,radius*1.25);
      ctx.beginPath();ctx.moveTo(-radius*.38,-radius*.65);ctx.lineTo(0,-radius);ctx.lineTo(radius*.38,-radius*.65);ctx.stroke();
      ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,Math.sin(t*3)*m*.005,radius*.155,radius*.29,0,0,Math.PI*2);ctx.fill();ctx.restore();
    }else{
      ctx.save();ctx.translate(x,cy);
      for(let j=0;j<3;j++){
        ctx.save();ctx.rotate(t*.13*(j%2?-1:1)+j*.45);
        ctx.globalAlpha=.85-j*.2;ctx.beginPath();
        if(theme==='geometric'){for(let k=0;k<=6;k++){let a=k*Math.PI/3,r=radius*(1+j*.45),xx=Math.sin(a)*r,yy=Math.cos(a)*r;k?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.closePath();}
        else ctx.ellipse(0,0,radius*(1+j*.38),radius*(.62+j*.21),0,0,Math.PI*2);
        ctx.stroke();ctx.restore();
      }
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,m*.014,0,Math.PI*2);ctx.fill();ctx.restore();
    }
  }
  applyCinematicLook(ctx,w,h,project.look);
  const vignette=ctx.createLinearGradient(0,0,0,h);vignette.addColorStop(0,'rgba(5,4,12,.65)');vignette.addColorStop(.31,'rgba(5,4,12,0)');vignette.addColorStop(.62,'rgba(5,4,12,0)');vignette.addColorStop(1,'rgba(5,4,12,.84)');ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fcf6eb';ctx.font='600 '+Math.floor(m*.048)+'px sans-serif';
  const title=wrap(ctx,scene.title,w*.84,2);title.forEach((line,j)=>ctx.fillText(line,cx,h*.1+j*m*.055));
  ctx.font='500 '+Math.floor(m*.031)+'px sans-serif';
  if(project.burnCaptions&&scene.caption.trim()){
    if(project.captionStyle==='classic'){
      const lines=wrap(ctx,scene.caption,w*.82,4), step=m*.046, boxH=lines.length*step+m*.035;const top=h*.89-boxH;
      ctx.fillStyle='rgba(0,0,0,.73)';ctx.fillRect(w*.06,top,w*.88,boxH);
      ctx.fillStyle='#fff';lines.forEach((line,j)=>ctx.fillText(line,cx,top+m*.032+j*step));
    }else{
      // Reflow all caption words into a safe area; never use a typewriter that
      // hides content or claims synchronization with speech. A four-pixel-like
      // settling offset is scene-time driven and fully readable from frame one.
      let font=Math.floor(m*.037),lines=[];
      const caption=scene.caption.trim().replace(/\s+/gu,' '),minFont=Math.max(10,Math.floor(m*.018));
      for(let n=0;n<5;n++){
        ctx.font='600 '+font+'px sans-serif';lines=wrap(ctx,caption,w*.78,256);
        if(lines.length<=6||font<=minFont||n===4)break;
        font=Math.max(minFont,Math.min(font-1,Math.floor(font*Math.sqrt(6/lines.length))));
      }
      const step=font*1.28,boxH=lines.length*step+m*.032,settle=project.captionStyle==='settle'?Math.max(0,1-(seconds-base)/.28)**2*m*.008:0;
      const top=h*.89-boxH+settle;
      ctx.fillStyle='rgba(5,5,13,.90)';ctx.fillRect(w*.07,top,w*.86,boxH);
      ctx.fillStyle=color;ctx.fillRect(w*.07,top,Math.max(2,m*.004),boxH);
      ctx.fillStyle='#fff';lines.forEach((line,j)=>ctx.fillText(line,cx,top+m*.016+step*.5+j*step));
    }
  }
  ctx.fillStyle='rgba(255,255,255,.12)';ctx.fillRect(0,h-7,w,7);ctx.fillStyle=color;ctx.fillRect(0,h-7,w*Math.min(1,seconds/animationDuration(project)),7);
}
function maxTotalOrThrow(p){assert(animationDuration(p)<=LIMIT,'Storyboard cannot exceed 120 seconds. Shorten or remove a scene first.');}
export function initAnimation(root){
  if(!(root instanceof Element))throw Error('Animation editor requires a root element.');
  root.replaceChildren();root.classList.add('la-studio');
  let exportFormat='auto';
  let project=example(),rendering=false,loading=false,abort=false,previewId=0,resultUrl='',position=0;
  const images=new Map();
  const head=make('header',null,'la-head');
  head.append(make('h2','Local animation studio'),make('p','Create procedural animated storyboards or animate cleared still images. No hosted AI, text-to-video generation or cloud uploads; everything stays in this tab unless you download it.'));
  const notice=make('p','Sample: original procedural illustrations; no film footage or voice generation is included. Real-time recording uses a 720p preview; Full HD export renders a native 1080 canvas at a lower 12 fps target on suitable desktops. Small or low-memory devices fall back to 720p and report why.','la-note');
  const status=make('p','Editing locally.','la-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const controls=make('div',null,'la-controls'),form=make('div',null,'la-fields'),scenes=make('div',null,'la-scenes'),media=make('section',null,'la-preview');
  const canvas=make('canvas');canvas.setAttribute('aria-label','Animated storyboard preview');canvas.setAttribute('role','img');
  const ctx=canvas.getContext('2d',{alpha:false});assert(ctx,'Canvas unavailable in this browser.');
  const previewRange=input('range','0',()=>{});previewRange.min='0';previewRange.step='.05';previewRange.setAttribute('aria-label','Seek timeline');
  const output=make('div',null,'la-output');
  const rights=make('input');rights.type='checkbox';const rightsLabel=label('I confirm the selected media and text are mine to use or properly licensed for this export.',rights);
  rightsLabel.classList.add('la-rights');
  const renderBtn=btn('Render real WebM video',()=>renderVideo());
  const cancelBtn=btn('Cancel rendering',()=>{abort=true;status.textContent='Cancelling export…'});cancelBtn.disabled=true;
  const playBtn=btn('Play preview',()=>{if(previewId){stopPreview();return;} if(position>=animationDuration(project))position=0;
    const start=performance.now()-position*1000;playBtn.textContent='Pause preview';
    const tick=now=>{if(rendering)return;position=Math.min(animationDuration(project),(now-start)/1000);draw(position);if(position<animationDuration(project)){previewId=requestAnimationFrame(tick);}else stopPreview();};
    previewId=requestAnimationFrame(tick);
  });
  previewRange.addEventListener('input',()=>{stopPreview();position=Number(previewRange.value);draw(position);});
  const timeText=make('p','');
  media.append(canvas,label('Timeline position',previewRange),timeText,playBtn);
  root.append(head,notice,controls,form,media,scenes,rightsLabel,renderBtn,cancelBtn,status,output);
  const titleBtn=btn('New blank project',()=>{if(confirm('Replace current editor project? Download a backup first if needed.')){replaceProject(validateAnimationProject({...example(),title:'Untitled original story',scenes:[blank()],audio:null}));}});
  const demoBtn=btn('Load 12-second example',()=>{if(confirm('Replace current editor project with the built-in example?'))replaceProject(example());});
  const backupBtn=btn('Download project JSON',()=>{try{const valid=validateAnimationProject(project);download(slug(valid.title)+'.lityfied-animation.json',new Blob([JSON.stringify(valid,null,2)],{type:'application/json'}));status.textContent='Portable project downloaded, including selected local images and soundtrack. Keep it private if it contains private media.';}catch(e){report(e);}});
  const importFile=make('input');importFile.type='file';importFile.accept='.json,application/json';importFile.setAttribute('aria-label','Import local animation project');
  importFile.addEventListener('change',async()=>{const file=importFile.files?.[0];importFile.value='';if(!file||loading||rendering)return;
    if(!confirm('Replace the current editor project? Download a backup first if needed.'))return;
    busy(true);try{assert(file.size<=MAX_PROJECT,'Project file exceeds 24 MB.');const next=validateAnimationProject(JSON.parse(await file.text()));const decoded=await preload(next);replaceProject(next,decoded);status.textContent='Project imported. Confirm media rights before exporting.';}catch(e){report(e);}finally{busy(false);}
  });
  const captionBtn=btn('Download SRT captions',()=>{const srt=animationSrt(project);if(!srt.trim())return report(Error('Add caption text before exporting captions.'));download(slug(project.title)+'.srt',new Blob([srt],{type:'text/plain;charset=utf-8'}));status.textContent='SRT captions downloaded. Review timing and wording.';});
  controls.append(titleBtn,demoBtn,backupBtn,label('Import JSON',importFile),captionBtn);
  function report(e){status.textContent=String(e?.message||e||'Export failed.');}
  function stopPreview(){if(previewId)cancelAnimationFrame(previewId);previewId=0;playBtn.textContent='Play preview';}
  function draw(t){const [w,h]=animationDimensions(project.shape,'720');if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;position=number(t,0,animationDuration(project));previewRange.max=String(animationDuration(project));previewRange.value=String(position);const [targetW,targetH]=animationDimensions(project.shape,project.quality);timeText.textContent=position.toFixed(2)+' / '+animationDuration(project)+' seconds · preview '+w+' × '+h+' · requested export '+targetW+' × '+targetH;paintFrame(ctx,w,h,project,images,position);}
  async function preload(p){const next=new Map();for(const s of p.scenes){const d=s.image?.data;if(d&&!next.has(d))next.set(d,await decodedImage(d));}return next;}
  function clearOutput(){if(resultUrl){URL.revokeObjectURL(resultUrl);resultUrl='';}output.replaceChildren();}
  function replaceProject(p,decoded=new Map()){stopPreview();clearOutput();project=p;images.clear();for(const [key,v]of decoded)images.set(key,v);rights.checked=false;position=0;rebuild();draw(0);status.textContent='Project loaded locally.';}
  function busy(v){loading=v;syncControls();}
  function syncControls(){for(const e of root.querySelectorAll('button,input,select,textarea'))e.disabled=rendering||loading;cancelBtn.disabled=!rendering;renderBtn.disabled=rendering||loading;}
  function change(fn,check=true){stopPreview();try{fn();if(check)maxTotalOrThrow(project);draw(position);}catch(e){report(e);}}
  function rebuild(){
    form.replaceChildren();
    const name=textInput(project.title,100,v=>change(()=>{project.title=clip(v,100)||'Untitled original story';}));
    const shape=sel([['16:9','16:9 landscape'],['9:16','9:16 portrait'],['1:1','1:1 square']],project.shape,v=>change(()=>project.shape=v));
    const quality=sel([['720','720p / square 720'],['1080','1080p / square 1080 (desktop; 12 fps target)']],project.quality,v=>change(()=>project.quality=v));
    const formats=sel([['auto','Automatic (best supported native format)'],['webm','WebM (browser-compatible)'],['mp4','MP4 (H.264; AAC required for soundtrack)']],exportFormat,v=>{exportFormat=v;refreshFormatNote();});
    const formatNote=make('p','','la-note');
    function refreshFormatNote(){
      const selected=typeof MediaRecorder!=='undefined'&&typeof MediaRecorder.isTypeSupported==='function'?recordingFormat(exportFormat,!!project.audio,v=>MediaRecorder.isTypeSupported(v)):null;
      renderBtn.textContent=selected?'Render real '+selected.label+' video':'Render local video';
      formatNote.textContent=selected?(selected.reason||('Native '+selected.label+' encoder available. '+(project.audio?'Soundtrack included.':'Silent export.'))):'No supported native encoder; JSON and SRT exports remain available.';
    }
    refreshFormatNote();
    const look=sel([['original','Original'],['amber','Amber / teal cinema'],['noir','Noir / slate'],['twilight','Twilight / violet']],project.look,v=>change(()=>project.look=v));
    const captionLook=sel([['classic','Classic'],['cinema','Cinema · contrast panel'],['settle','Cinema · gentle scene entrance']],project.captionStyle,v=>change(()=>project.captionStyle=v));
    const styleNote=make('p','Optional color looks grade the canvas only. Cinema captions use scene timing, not speech recognition or lip-sync. Original assets stay untouched.','la-note');
    const burn=make('input');burn.type='checkbox';burn.checked=project.burnCaptions;burn.addEventListener('change',()=>change(()=>project.burnCaptions=burn.checked));
    const audio=make('input');audio.type='file';audio.accept='audio/*';audio.addEventListener('change',async()=>{const f=audio.files?.[0];audio.value='';if(!f)return;busy(true);try{const next=await fileToData(f,MAX_AUDIO,MIME_AUDIO);validateAnimationProject({...project,audio:next});project.audio=next;rebuild();status.textContent='Audio selected: '+next.name+'. Audio is included in the render, not the visual-only preview.';}catch(e){report(e);}finally{busy(false);}});
    const soundLabel=make('p',project.audio?'Soundtrack: '+project.audio.name:'No soundtrack selected (silent render).');
    form.append(label('Project title',name),label('Aspect ratio',shape),label('Resolution',quality),label('Video format',formats),formatNote,label('Color look',look),label('Caption style',captionLook),styleNote,label('Burn scene captions into video',burn),
      label('Optional cleared soundtrack / narration (12 MB max)',audio),soundLabel,btn('Remove soundtrack',()=>{project.audio=null;rebuild();}));
    scenes.replaceChildren();
    project.scenes.forEach((s,i)=>{
      const panel=make('article',null,'la-scene');panel.append(make('h3','Scene '+(i+1)));
      const name=textInput(s.title,100,v=>change(()=>s.title=clip(v,100)));
      const caption=make('textarea');caption.value=s.caption;caption.maxLength=240;caption.rows=2;caption.addEventListener('change',()=>change(()=>s.caption=clip(caption.value,240)));
      const duration=input('number',String(s.seconds),v=>{const old=s.seconds;try{s.seconds=Math.round(number(v,1,20));maxTotalOrThrow(project);draw(position);}catch(e){s.seconds=old;report(e);}duration.value=String(s.seconds);});
      duration.min='1';duration.max='20';duration.step='1';
      const theme=sel([['cosmic','Cosmic rings'],['lantern','Lantern'],['geometric','Sacred geometry']],s.theme,v=>change(()=>s.theme=v));
      const motion=sel([['push','Slow push-in'],['pan','Gentle pan'],['still','Steady frame']],s.motion,v=>change(()=>s.motion=v));
      const color=input('color',s.color,v=>change(()=>s.color=v));
      const file=make('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';
      file.addEventListener('change',async()=>{const f=file.files?.[0];file.value='';if(!f)return;busy(true);try{
        const next=await fileToData(f,MAX_IMAGE,MIME_IMAGE),decoded=await decodedImage(next.data);const nextScenes=project.scenes.map((row,j)=>j===i?{...row,image:next}:row);
        validateAnimationProject({...project,scenes:nextScenes});if(s.image?.data&&!project.scenes.some((r,j)=>j!==i&&r.image?.data===s.image.data))images.delete(s.image.data);
        s.image=next;images.set(next.data,decoded);rebuild();draw(position);status.textContent='Image loaded locally.';
      }catch(e){report(e);}finally{busy(false);}});
      const row=make('div',null,'la-fields');row.append(label('Title',name),label('Caption (optional)',caption),label('Seconds',duration),label('Procedural background',theme),label('Motion',motion),label('Accent color',color),label('Local still image (PNG/JPEG/WebP, 3 MB max)',file),make('p',s.image?'Image: '+s.image.name:'Using generated procedural illustration.'));
      const actions=make('div',null,'la-controls');
      const move=step=>{const j=i+step;if(j<0||j>=project.scenes.length)return;[project.scenes[i],project.scenes[j]]=[project.scenes[j],project.scenes[i]];rebuild();draw(position);};
      actions.append(btn('Move earlier',()=>move(-1)),btn('Move later',()=>move(1)),btn('Use procedural background',()=>{const old=s.image?.data;s.image=null;if(old&&!project.scenes.some(r=>r.image?.data===old))images.delete(old);rebuild();draw(position);}),btn('Remove scene',()=>{if(project.scenes.length===1)return report(Error('Keep at least one scene.'));
      const old=project.scenes.splice(i,1)[0].image?.data;if(old&&!project.scenes.some(r=>r.image?.data===old))images.delete(old);rebuild();draw(position);}));
      panel.append(row,actions);scenes.append(panel);
    });
    scenes.append(btn('Add scene',()=>{if(project.scenes.length>=MAX_SCENES||animationDuration(project)+5>LIMIT)return report(Error('Limit: 12 scenes and 120 seconds.'));
    project.scenes.push(blank());rebuild();draw(position);}));
    syncControls();
  }
  async function renderVideo(){
    if(rendering||loading)return;
    if(!rights.checked)return report(Error('Confirm usage rights before rendering.'));
    if(!canvas.captureStream||typeof MediaRecorder==='undefined')return report(Error('This browser cannot record Canvas video. Try a recent Chrome, Edge or Firefox browser.'));
    let stream,recorder,audioCtx,audioSource,sourceStream,timer,parts=[],frameTimer,abortReason='',frameCount=0,frameWork=0,frameWorst=0;
    try{
      const p=validateAnimationProject(project),duration=animationDuration(p);
      const format=recordingFormat(exportFormat,!!p.audio,v=>MediaRecorder.isTypeSupported(v));
      assert(format,'This browser does not support compatible native recording. You can still export project JSON and SRT captions.');
      let profile=recordingProfile(p.quality,format);
      if(document.hidden)throw Error('Keep the animation editor visible during rendering.');
      stopPreview();clearOutput();position=0;draw(0);
      rendering=true;abort=false;syncControls();
      status.textContent=(format.reason?format.reason+' ':'')+'Preparing '+duration+'-second '+format.label+' render. Keep this page visible.';
      // Resume in the original click gesture, before asynchronous image decoding.
      if(p.audio){
        const AudioCtx=globalThis.AudioContext||globalThis.webkitAudioContext;
        assert(AudioCtx,'Your browser does not support local soundtrack rendering.');
        audioCtx=new AudioCtx();await audioCtx.resume();
        const audio=await audioCtx.decodeAudioData(toBuffer(p.audio.data));
        assert(audio.duration>0,'The soundtrack is empty or unsupported.');
        const destination=audioCtx.createMediaStreamDestination();audioSource=audioCtx.createBufferSource();audioSource.buffer=audio;
        audioSource.connect(destination);sourceStream=destination.stream;
      }
      const decoded=await preload(p);
      if(abort)return report(Error('Export cancelled.'));
      function resize(quality){const [w,h]=animationDimensions(p.shape,quality);canvas.width=w;canvas.height=h;}
      if(profile.quality==='1080'){
        // Measure real Canvas draws at native full-HD dimensions, not a scaled 720 preview.
        // This is an early conservative gate, not a guarantee that the encoder can sustain 12fps.
        resize('1080');
        const times=[];
        for(let k=0;k<6;k++){
          if(abort||document.hidden)throw Error('Keep the editor visible for the render test.');
          const start=performance.now();
          paintFrame(ctx,canvas.width,canvas.height,p,decoded,duration*(k+.5)/6);
          // Read one pixel to flush a queued raster operation before measuring.
          ctx.getImageData(0,0,1,1);
          times.push(performance.now()-start);
          await new Promise(resolve=>setTimeout(resolve,0));
        }
        const avg=times.reduce((n,v)=>n+v,0)/times.length;
        const worst=Math.max(...times);
        if(avg>62||worst>125)profile={quality:'720',fps:24,reason:'Native HD drawing test exceeded this device’s frame budget ('+avg.toFixed(0)+' ms average, '+worst.toFixed(0)+' ms slowest)'};
      }
      resize(profile.quality);
      paintFrame(ctx,canvas.width,canvas.height,p,decoded,0);
      const dimensions=canvas.width+' × '+canvas.height;
      // Manual frame capture avoids asking the recorder to sample more often
      // than we actually draw, especially at native 1080.
      let manual=false;
      if(profile.quality==='1080'){
        stream=canvas.captureStream(0);
        const track=stream.getVideoTracks()[0];
        manual=typeof track?.requestFrame==='function';
        if(!manual){stream.getTracks().forEach(t=>t.stop());stream=canvas.captureStream(profile.fps);}
      }else stream=canvas.captureStream(profile.fps);
      const frameTrack=stream.getVideoTracks()[0];
      if(sourceStream)sourceStream.getAudioTracks().forEach(track=>stream.addTrack(track));
      recorder=new MediaRecorder(stream,{mimeType:format.mime,
        videoBitsPerSecond:profile.quality==='1080'?2900000:2500000,audioBitsPerSecond:128000});
      const done=new Promise((resolve,reject)=>{
        recorder.ondataavailable=e=>{if(e.data?.size)parts.push(e.data)};
        recorder.onerror=()=>reject(Error('Browser recording failed.'));
        recorder.onstop=resolve;
      });
      const run=new Promise(resolve=>{
        const interval=1000/profile.fps,start=performance.now();recorder.start(250);audioSource?.start(0);
        const frame=now=>{
          const elapsed=Math.min(duration,(now-start)/1000);
          if(abort||document.hidden||!root.isConnected){abortReason=abort?'Cancelled by user':document.hidden?'Tab hidden':'Editor removed';abort=true;resolve();return;}
          const workStart=performance.now();
          paintFrame(ctx,canvas.width,canvas.height,p,decoded,elapsed);
          if(manual)frameTrack.requestFrame();
          const work=performance.now()-workStart;frameCount++;frameWork+=work;frameWorst=Math.max(frameWorst,work);
          status.textContent=(profile.reason?'720p fallback: '+profile.reason+'. ':'')+'Rendering '+dimensions+' · '+elapsed.toFixed(1)+' / '+duration+' seconds…';
          // Allow the final frame to reach the recorder before stopping.
          if(elapsed>=duration){frameTimer=setTimeout(resolve,interval);return;}
          const next=start+(Math.floor((performance.now()-start)/interval)+1)*interval;
          frameTimer=setTimeout(()=>frame(performance.now()),Math.max(0,next-performance.now()));
        };
        frameTimer=setTimeout(()=>frame(performance.now()),0);
        timer=setTimeout(()=>{abortReason='Render timed out';abort=true;resolve()},(duration+15)*1000);
      });
      await Promise.race([run,done.then(()=>{throw Error('Recorder stopped before completing the storyboard.')})]);
      clearTimeout(frameTimer);clearTimeout(timer);if(recorder.state!=='inactive')recorder.stop();
      await done;
      if(abort){status.textContent=(abortReason||'Export cancelled')+'. No partial video was offered.';return;}
      const actual=(recorder.mimeType||format.mime).toLowerCase();
      assert(actual.startsWith('video/'+format.ext),'Recorder returned an unexpected container; no mismatched file was offered.');
      // Explicitly reject a reported non-AAC MP4 audio codec. Some browsers
      // report only the requested container; actual downloaded file needs review.
      if(format.ext==='mp4'&&actual.includes('codecs='))assert(/avc1|avc3/.test(actual)&&(!p.audio||/mp4a/.test(actual)),'Recorder returned unexpected MP4 codecs; no incompatible file was offered.');
      const blob=new Blob(parts,{type:actual});
      assert(blob.size>0,'The recorder returned an empty file.');
      resultUrl=URL.createObjectURL(blob);const video=make('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.src=resultUrl;
      const a=make('a','Download recorded '+format.label,'la-btn');a.href=resultUrl;a.download=slug(p.title)+'-'+canvas.width+'x'+canvas.height+'.'+format.ext;
      const edit=make('a','Open in Lityfied Cut (download & import this file)','la-btn');edit.href='/creator-lab/editor';
      output.append(make('h3','Review the actual recorded file · '+dimensions),video,a,edit,
        make('p','Native Canvas output '+dimensions+' · '+profile.fps+' fps capture target · '+frameCount+' frame draws · '+(frameWork/Math.max(frameCount,1)).toFixed(1)+' ms average draw; '+frameWorst.toFixed(0)+' ms slowest. Actual encoded frames and timing depend on the browser and device.'),
        make('p','Review-cut only. Check playback, audio, captions and rights before external delivery or publication. No automatic posting.'));
      if(format.reason)output.append(make('p',format.reason,'la-note'));
      if(profile.reason)output.append(make('p','720p fallback: '+profile.reason+'. This file is not 1080p.','la-note'));
      if(frameCount<Math.max(1,duration*profile.fps*.75))output.append(make('p','Device fell below the target draw count; review cadence or retry at 720p in a quiet browser tab.','la-note'));
      status.textContent=format.label+' recorded: '+dimensions+' · '+Math.round(blob.size/1024)+' KB. '+(p.audio?'Soundtrack included.':'Silent export.')+(profile.reason?' 720p fallback: '+profile.reason+'.':'')+(format.reason?' '+format.reason:'')+' Review and download the actual file.';
    }catch(e){report(e);}
    finally{clearTimeout(frameTimer);clearTimeout(timer);try{if(recorder&&recorder.state!=='inactive')recorder.stop()}catch{}try{audioSource?.stop()}catch{};
      stream?.getTracks().forEach(t=>t.stop());sourceStream?.getTracks().forEach(t=>t.stop());try{await audioCtx?.close()}catch{}rendering=false;syncControls();draw(0);}
  }
  rebuild();draw(0);
  return {getProject:()=>validateAnimationProject(project),destroy:()=>{abort=true;stopPreview();clearOutput();root.replaceChildren();}};
}
