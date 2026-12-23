
'use strict';
(()=>{
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], STORAGE='lityfied.creatorlab.v2';
let store={projects:[],current:null},activeView='home',renderAbort=false,rendering=false,previewTimer=0,posterJob=0,musicFile=null;
let cloudActive=false, cloudTimer=0, cloudSaving=false, cloudPending=false, cloudPaused=false;
const CLOUD_FLAG='lityfied.creator.cloud.enabled.v1';
const rnd=()=>crypto.randomUUID?crypto.randomUUID():'p-'+Date.now().toString(36)+Math.random().toString(36).slice(2);
const clean=s=>String(s||'').trim(), byId=id=>store.projects.find(p=>p.id===id),current=()=>byId(store.current),safeText=(s,max=2000)=>clean(s).slice(0,max);
function safeGet(){try{const data=JSON.parse(localStorage.getItem(STORAGE)||'null');if(data&&Array.isArray(data.projects)){store.projects=data.projects.filter(p=>p&&typeof p.id==='string'&&Array.isArray(p.shots)).slice(0,40);store.current=data.current;}else store={projects:[],current:null}}catch(_){store={projects:[],current:null}}}
function save(){try{localStorage.setItem(STORAGE,JSON.stringify(store))}catch(e){toast('Local storage is full. Export a project backup.',true)}refreshMetrics();if(cloudActive&&!cloudPaused)queueCloudSync()}
function toast(msg,error=false){const t=$('#toast');t.textContent=msg;t.className='toast'+(error?' error':'');t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,3900)}
function download(name,data,mime){const blob=data instanceof Blob?data:new Blob([data],{type:mime||'text/plain'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),120000)}
function slug(s){return clean(s).replace(/[^\w-]+/g,'-').replace(/-+/g,'-').toLowerCase().slice(0,45)||'lityfied'}
function escapeF(s){return safeText(s).replace(/\r/g,'').replace(/\n+/g,' ').replace(/[\u2028\u2029]/g,' ')}
function makeShots(concept,type){const s=escapeF(concept).slice(0,320),story=type==='Music video';return [{id:rnd(),scene:'01 · Opening',lens:'24mm',move:'Crane reveal',duration:4,action:(story?'A rhythmic wide reveal opens the performance world. ':'Establish the world, setting and atmosphere. ')+s},{id:rnd(),scene:'01 · Opening',lens:'35mm',move:'Tracking',duration:5,action:story?'Follow the performer through a signature gesture as the rhythm intensifies.':'Follow the protagonist toward their first meaningful choice. Introduce a defining prop.'},{id:rnd(),scene:'01 · Opening',lens:'85mm',move:'Slow push-in',duration:5,action:story?'Close-up performance beat timed to the emotional hook.':'Close on a revealing detail. Let the audience recognize an unresolved secret.'}]}
function createProject({name,concept,type,style}){const p={id:rnd(),title:safeText(name,85),concept:safeText(concept,2500),type,style,shots:makeShots(concept,type),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),poster:{tagline:'EVERY STORY BEGINS SOMEWHERE',palette:'violet',type:'modern'}};store.projects.unshift(p);store.current=p.id;save();return p}
function touch(p){p.updatedAt=new Date().toISOString();save()}
function requireProject(){const p=current();if(p)return p;toast('Create a project to use this tool.',true);openNew();return null}
function refreshMetrics(){$('#metricProjects').textContent=store.projects.length;$('#metricShots').textContent=store.projects.reduce((a,p)=>a+p.shots.length,0)}
function createTile(p){const b=document.createElement('button');b.className='project-tile';b.style.textAlign='left';b.style.color='inherit';const t=document.createElement('strong');t.textContent=p.title;const sub=document.createElement('small');sub.className='type';sub.textContent=p.type+' · '+p.shots.length+' shots';const desc=document.createElement('p');desc.textContent=p.concept;const time=document.createElement('small');time.textContent='Edited '+new Date(p.updatedAt).toLocaleDateString();b.append(t,sub,desc,time);b.onclick=()=>{store.current=p.id;save();show('story');toast('Opened '+p.title)};return b}
function renderProjects(){for(const id of ['recentProjects','libraryProjects']){const area=$('#'+id);area.replaceChildren();const items=id==='recentProjects'?store.projects.slice(0,3):store.projects;if(!items.length){const el=document.createElement('div');el.className='empty';el.style.gridColumn='1/-1';const b=document.createElement('b');b.textContent='Your next story begins here';const span=document.createElement('span');span.textContent='Create a project to build your first shot list.';el.append(b,span);area.append(el)}items.forEach(p=>area.append(createTile(p)));}if(store.projects.length){const panel=document.createElement('div');panel.style.marginTop='20px';panel.className='toolbar';const backup=document.createElement('button');backup.className='btn';backup.textContent='Download current project JSON';backup.onclick=()=>{const p=current();if(p)download(slug(p.title)+'.lityfied.json',JSON.stringify({kind:'lityfied-project',version:1,project:p},null,2),'application/json')};const remove=document.createElement('button');remove.className='btn danger';remove.textContent='Delete current project';remove.onclick=async()=>{const p=current();if(!p||!confirm('Delete '+p.title+' from this browser? Export a backup first.'))return;if(cloudActive){try{await cloudCall('delete',{id:p.id})}catch(e){return toast('Cloud deletion failed. Try again; project is still safe locally.',true)}}store.projects=store.projects.filter(x=>x.id!==p.id);store.current=store.projects[0]?.id||null;save();renderProjects();renderShots();toast('Project deleted')};panel.append(backup,remove);$('#libraryActions').replaceChildren(panel);}else $('#libraryActions').replaceChildren();}
function show(view){if(view!=='home'&&view!=='library'&&!current()){openNew();return}activeView=view;$$('.view').forEach(e=>e.classList.toggle('active',e.id==='view-'+view));$$('.nav[data-view]').forEach(e=>e.classList.toggle('active',e.dataset.view===view));$('#crumb').textContent='Creator Lab / '+({home:'Overview',story:'Storyboard Studio',poster:'Graphics & Posters',teaser:'Motion Teaser',library:'My Projects'}[view]||view);if(view==='story')renderShots();if(view==='poster')loadPoster();if(view==='teaser')loadTeaser();if(view==='home'||view==='library')renderProjects();window.scrollTo({top:0,behavior:'smooth'})}
function openNew(){$('#projectModal').classList.remove('hidden');setTimeout(()=>$('#newProjectName').focus(),60)}function closeNew(){$('#projectModal').classList.add('hidden')}
function makeField(label,input){const wrap=document.createElement('label');wrap.className='label';wrap.textContent=label;wrap.append(input);return wrap}
function renderShots(){const p=current(),box=$('#shotBoard');box.replaceChildren();$('#storyStatus').replaceChildren();if(!p){box.innerHTML='<div class="empty">No project selected.</div>';return}const summary=document.createElement('div');summary.className='panel';summary.style.marginBottom='15px';const title=document.createElement('strong');title.textContent=p.title+' · '+p.type;const desc=document.createElement('p');desc.style.cssText='color:#9eb0c8;line-height:1.7;margin:12px 0';desc.textContent=p.concept;const total=document.createElement('span');total.className='pill';total.textContent=p.shots.length+' shots · '+p.shots.reduce((a,x)=>a+Number(x.duration||0),0)+' seconds of planned footage';summary.append(title,desc,total);$('#storyStatus').append(summary);p.shots.forEach((sh,i)=>{const card=document.createElement('article');card.className='shot';const number=document.createElement('div');number.className='shot-index';number.textContent=String(i+1).padStart(2,'0');const body=document.createElement('div');const scene=document.createElement('input');scene.value=sh.scene||'';scene.maxLength=110;scene.setAttribute('aria-label','Scene heading');scene.onchange=()=>{sh.scene=safeText(scene.value,110);touch(p)};const action=document.createElement('textarea');action.value=sh.action;action.maxLength=1500;action.setAttribute('aria-label','Shot action');action.onchange=()=>{sh.action=safeText(action.value,1500);touch(p)};const pair=document.createElement('div');pair.className='pair';const lens=document.createElement('select');['14mm','24mm','35mm','50mm','85mm','135mm'].forEach(v=>{const opt=new Option(v,v);lens.add(opt)});lens.value=sh.lens;lens.onchange=()=>{sh.lens=lens.value;touch(p)};const movement=document.createElement('select');['Locked tripod','Tracking','Handheld','Slow push-in','Crane reveal','Whip pan','Dolly','Aerial'].forEach(v=>movement.add(new Option(v,v)));movement.value=sh.move;movement.onchange=()=>{sh.move=movement.value;touch(p)};const duration=document.createElement('input');duration.type='number';duration.min='1';duration.max='20';duration.value=sh.duration;duration.onchange=()=>{sh.duration=Math.min(20,Math.max(1,Number(duration.value)||3));duration.value=sh.duration;touch(p);renderShots()};pair.append(makeField('Lens',lens),makeField('Camera move',movement),makeField('Duration (sec)',duration));const ctrls=document.createElement('div');ctrls.className='shot-controls';const opts=[['↑ Move up',()=>moveShot(i,-1)],['↓ Move down',()=>moveShot(i,1)],['＋ Duplicate',()=>{p.shots.splice(i+1,0,{...sh,id:rnd()});touch(p);renderShots()}],['✕ Remove',()=>{if(p.shots.length===1)return toast('Keep at least one shot.',true);p.shots.splice(i,1);touch(p);renderShots()}]];opts.forEach(([txt,fn])=>{const b=document.createElement('button');b.className='btn';b.textContent=txt;b.onclick=fn;ctrls.append(b)});body.append(scene,action,pair,ctrls);card.append(number,body);box.append(card)});}
function moveShot(i,step){const p=current(),j=i+step;if(j<0||j>=p.shots.length)return;[p.shots[i],p.shots[j]]=[p.shots[j],p.shots[i]];touch(p);renderShots()}
function addShot(){const p=requireProject();if(!p)return;if(p.shots.length>=250)return toast('Free editor limit: 250 shots per browser project.',true);p.shots.push({id:rnd(),scene:'New scene',lens:'35mm',move:'Locked tripod',duration:4,action:'Describe what happens, how the camera moves, and the emotional beat.'});touch(p);renderShots()}
function fountain(){const p=requireProject();if(!p)return;let out=p.title.toUpperCase()+'\nWritten with Lityfied Creator Lab\n\n';let last='';p.shots.forEach((sh,i)=>{if(sh.scene!==last){out+='\nINT. '+escapeF(sh.scene).toUpperCase()+' - DAY\n\n';last=sh.scene}out+=`SHOT ${i+1} — ${sh.lens}; ${sh.move}; ${sh.duration}s\n${escapeF(sh.action)}\n\n`});download(slug(p.title)+'.fountain',out,'text/plain')}
function csv(){const p=requireProject();if(!p)return;const q=s=>'"'+String(s).replaceAll('"','""')+'"';const out=[['Shot','Scene','Lens','Movement','Duration Seconds','Action'].join(',')].concat(p.shots.map((s,i)=>[i+1,s.scene,s.lens,s.move,s.duration,s.action].map(q).join(','))).join('\r\n');download(slug(p.title)+'-shotlist.csv','\ufeff'+out,'text/csv;charset=utf-8')}
const palettes={violet:['#080918','#38234f','#a677de','#e8b7d4'],ember:['#17090f','#632034','#e27b5a','#f6cb9a'],ocean:['#04131d','#0c4263','#3b97c6','#c4e6eb'],noir:['#070707','#33343e','#a6a8ad','#eeeef0'],sage:['#091b20','#1a4f50','#58b09a','#d0e8bc']};
function posterDraw(){const c=$('#posterCanvas'),ctx=c.getContext('2d'),p=current();if(!p)return;const w=c.width,h=c.height,pa=palettes[$('#posterPalette').value]||palettes.violet;const gr=ctx.createLinearGradient(0,0,w,h);gr.addColorStop(0,pa[0]);gr.addColorStop(.5,pa[1]);gr.addColorStop(1,pa[0]);ctx.fillStyle=gr;ctx.fillRect(0,0,w,h);ctx.save();const rg=ctx.createRadialGradient(w*.54,h*.35,0,w*.54,h*.35,760);rg.addColorStop(0,pa[2]+'b8');rg.addColorStop(.5,pa[2]+'27');rg.addColorStop(1,'transparent');ctx.fillStyle=rg;ctx.fillRect(0,0,w,h);ctx.globalAlpha=.35;for(let i=0;i<90;i++){const x=(i*337)%w,y=(i*593)%h;ctx.fillStyle=pa[3];ctx.beginPath();ctx.arc(x,y,1+(i%3),0,Math.PI*2);ctx.fill()}ctx.restore();ctx.fillStyle=pa[0]+'dd';ctx.beginPath();ctx.moveTo(0,h*.79);ctx.lineTo(w*.21,h*.43);ctx.lineTo(w*.47,h*.82);ctx.lineTo(w*.7,h*.38);ctx.lineTo(w,h*.76);ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.fill();ctx.strokeStyle=pa[3]+'88';ctx.lineWidth=3;ctx.beginPath();ctx.arc(w*.61,h*.37,w*.21,Math.PI*.2,Math.PI*1.7);ctx.stroke();ctx.textAlign='center';ctx.fillStyle=pa[3];ctx.font='700 26px Inter,Arial,sans-serif';ctx.letterSpacing='8px';ctx.fillText('A LITYFIED ORIGINAL CONCEPT',w/2,108);ctx.letterSpacing='0px';ctx.fillStyle='#f5f1fa';const family=$('#posterType').value==='serif'?'Georgia,serif':$('#posterType').value==='mono'?'monospace':'Inter,Arial,sans-serif';drawWrapped(ctx,($('#posterTitle').value||p.title).toUpperCase(),w*.5,h*.66,1050,105,930,family,800);ctx.fillStyle='#e9d8ee';ctx.font='500 35px Inter,Arial';drawWrapped(ctx,$('#posterTagline').value,w/2,h*.84,940,46,104,family,500);ctx.fillStyle=pa[3];ctx.font='700 20px Inter,Arial';ctx.letterSpacing='6px';ctx.fillText('CONCEPT ART  •  LITYFIED STUDIO',w/2,h-94);ctx.letterSpacing='0px'}
function drawWrapped(ctx,text,x,y,width,lineSize,fontSize,family,weight){let size=fontSize,lines=[];for(let attempts=0;attempts<12;attempts++){ctx.font=weight+' '+size+'px '+family;let words=String(text||'').split(/\s+/),line='',trial=[];for(const word of words){const next=line?line+' '+word:word;if(ctx.measureText(next).width>width&&line){trial.push(line);line=word}else line=next}if(line)trial.push(line);lines=trial;if(lines.length<=3&&Math.max(...lines.map(s=>ctx.measureText(s).width))<=width)break;size-=6}ctx.font=weight+' '+size+'px '+family;const height=size*1.1;lines.slice(0,4).forEach((line,i)=>ctx.fillText(line,x,y+i*height))}
function loadPoster(){const p=current();if(!p)return;$('#posterTitle').value=p.title;$('#posterTagline').value=p.poster?.tagline||'EVERY STORY BEGINS SOMEWHERE';$('#posterPalette').value=p.poster?.palette||'violet';$('#posterType').value=p.poster?.type||'modern';posterDraw()}
function posterChange(){const p=current();if(!p)return;p.poster={tagline:safeText($('#posterTagline').value,180),palette:$('#posterPalette').value,type:$('#posterType').value};touch(p);posterDraw()}
function posterDownload(){const p=requireProject();if(!p)return;posterDraw();$('#posterCanvas').toBlob(blob=>{if(blob)download(slug(p.title)+'-poster.png',blob,'image/png');else toast('PNG export unavailable in this browser.',true)},'image/png')}
function drawTeaserFrame(t,total){const p=current(),c=$('#teaserCanvas'),ctx=c.getContext('2d'),w=c.width,h=c.height;if(!p)return;const pa=palettes[p.poster?.palette||'violet']||palettes.violet;const sceneIndex=Math.min(p.shots.length-1,Math.floor(t/Math.max(.5,total/Math.min(5,p.shots.length)))),sh=p.shots[Math.max(0,sceneIndex)]||{action:p.concept};const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,pa[0]);bg.addColorStop(.5,pa[1]);bg.addColorStop(1,'#090e21');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);ctx.save();ctx.globalAlpha=.2;for(let i=0;i<24;i++){const x=(i*157+t*29)%w,y=(i*89+Math.sin(t*.4+i)*40)%h;ctx.fillStyle=pa[3];ctx.beginPath();ctx.arc(x,y,10+i%16,0,Math.PI*2);ctx.fill()}ctx.restore();ctx.lineWidth=2;ctx.strokeStyle=pa[3]+'99';ctx.beginPath();ctx.arc(w*.66,h*.41,165+Math.sin(t)*25,0,Math.PI*2);ctx.stroke();ctx.save();ctx.translate(Math.sin(t*.22)*18,Math.sin(t*.33)*12);ctx.textAlign='center';ctx.fillStyle='#ffffff';ctx.font='800 69px Inter,Arial,sans-serif';let heading=sceneIndex===0?p.title:sh.scene?.replace(/^\d+\s*[·-]\s*/,'')||'THE STORY CONTINUES';drawWrapped(ctx,heading.toUpperCase(),w/2,h*.44,w*.82,71,70,'Inter,Arial',800);ctx.fillStyle=pa[3];ctx.font='500 28px Inter,Arial';const subtitle=sceneIndex===0?p.concept:sh.action;drawWrapped(ctx,subtitle.slice(0,125),w/2,h*.68,w*.76,38,27,'Inter,Arial',500);ctx.restore();ctx.fillStyle='#ffffff9c';ctx.font='bold 16px Inter,Arial';ctx.fillText('A LITYFIED MOTION CONCEPT',w*.055,52);ctx.fillStyle=pa[3];ctx.fillRect(0,h-9,w*Math.max(0,Math.min(1,t/total)),9)}
function loadTeaser(){const p=current();if(!p)return;$('#teaserStatus').textContent='Ready · '+p.shots.length+' shots available · motion graphics only';drawTeaserFrame(0,Number($('#teaserDuration').value)||15);const area=$('#teaserShots');area.replaceChildren();p.shots.slice(0,5).forEach((sh,i)=>{const el=document.createElement('div');el.className='shot';const a=document.createElement('strong');a.textContent=String(i+1).padStart(2,'0');const d=document.createElement('p');d.style.margin='0';d.style.color='#afbed1';d.textContent=sh.action.slice(0,100);el.append(a,d);area.append(el)})}
function teaserPreview(){if(previewTimer)cancelAnimationFrame(previewTimer);let start=performance.now(),dur=Number($('#teaserDuration').value)||15,frames=0;function tick(now){drawTeaserFrame(((now-start)/1000)%dur,dur);if(++frames<250){previewTimer=requestAnimationFrame(tick)}else previewTimer=0}previewTimer=requestAnimationFrame(tick)}
async function makeTeaser(){
  const p=requireProject();if(!p||rendering)return;
  const canvas=$('#teaserCanvas'),status=$('#teaserStatus'),box=$('#teaserDownloadArea');
  if(!canvas.captureStream||!window.MediaRecorder){toast('Video export needs canvas capture and MediaRecorder. Try Chrome/Edge.',true);return}
  const file=musicFile, match=$('#teaserDuration').value==='audio';
  if(match&&!file){toast('Select a recorded narration or soundtrack to match its length.',true);return}
  if(file&&file.size>25*1024*1024){toast('Audio exceeds the 25 MB local preview limit.',true);return}
  const types=file?['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4']:['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm','video/mp4'];
  const mime=types.find(t=>MediaRecorder.isTypeSupported(t));if(!mime){toast('No compatible video recording format available here.',true);return}
  if(previewTimer)cancelAnimationFrame(previewTimer);
  rendering=true;renderAbort=false;box.replaceChildren();$('#teaserRender').disabled=true;$('#teaserStop').disabled=false;
  let duration=Number($('#teaserDuration').value)||15,audioContext,source,stream,videoStream,recorder,done;
  try{
    let audioTracks=[];
    if(file){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)throw Error('Local audio processing is not supported by this browser.');
      audioContext=new AC();await audioContext.resume();
      const buffer=await audioContext.decodeAudioData(await file.arrayBuffer());
      if(!Number.isFinite(buffer.duration)||buffer.duration<=0)throw Error('The selected audio is empty or unreadable.');
      if(match){
        if(buffer.duration>59)throw Error('Match audio supports recordings up to 59 seconds, allowing one second for the ending.');
        duration=Math.max(2,buffer.duration+.5);
      }else if(buffer.duration>duration){
        throw Error('The selected audio is longer than the video. Choose Match audio to keep it complete.');
      }
      source=audioContext.createBufferSource();source.buffer=buffer;
      const destination=audioContext.createMediaStreamDestination();
      source.connect(destination);audioTracks=destination.stream.getAudioTracks();
    }
    drawTeaserFrame(0,duration);
    videoStream=canvas.captureStream(24);
    stream=new MediaStream([...videoStream.getVideoTracks(),...audioTracks]);
    recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000});
    const parts=[];
    recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    done=new Promise((resolve,reject)=>{recorder.onerror=e=>reject(e.error||Error('Recorder error'));recorder.onstop=resolve});
    recorder.start(1000);
    // Start audio only after the recorder has started; previously playback
    // began before recorder creation and could omit the first spoken words.
    if(source)source.start();
    const start=performance.now();
    await new Promise(resolve=>{function frame(now){
      const elapsed=(now-start)/1000;
      if(current()?.id!==p.id||document.hidden)renderAbort=true;
      drawTeaserFrame(Math.min(duration,elapsed),duration);
      $('#teaserProgress').style.width=Math.min(100,100*elapsed/duration)+'%';
      status.textContent='Recording motion teaser… '+Math.min(100,Math.round(elapsed/duration*100))+'%';
      if(elapsed>=duration||renderAbort){resolve();return}requestAnimationFrame(frame)
    }requestAnimationFrame(frame)});
    if(recorder.state!=='inactive')recorder.stop();await done;
    if(renderAbort){status.textContent='Export cancelled. No incomplete preview is offered.';return}
    const result=new Blob(parts,{type:recorder.mimeType||mime});if(!result.size)throw Error('The browser returned an empty file');
    const ext=result.type.includes('mp4')?'mp4':'webm',b=document.createElement('button');
    b.className='btn primary';b.textContent='↓ Download '+ext.toUpperCase()+' teaser ('+(result.size/1e6).toFixed(1)+' MB)';
    b.onclick=()=>download(slug(p.title)+'-motion-teaser.'+ext,result,result.type);box.append(b);
    status.textContent='Teaser rendered successfully. Download and review your real video file.';toast('Motion teaser recorded in your browser');
  }catch(e){status.textContent='Export failed: '+e.message;toast(e.message,true)}
  finally{try{if(recorder&&recorder.state!=='inactive')recorder.stop()}catch(_){}try{source?.stop()}catch(_){}try{await audioContext?.close()}catch(_){}stream?.getTracks().forEach(x=>x.stop());videoStream?.getTracks().forEach(x=>x.stop());rendering=false;$('#teaserRender').disabled=false;$('#teaserStop').disabled=true}
}
function exportAll(){download('lityfied-creator-lab-backup.json',JSON.stringify({kind:'lityfied-backup',version:2,exportedAt:new Date().toISOString(),projects:store.projects},null,2),'application/json')}
async function importFile(f){if(!f)return;if(f.size>2*1024*1024)return toast('Project backup exceeds 2 MB.',true);try{const data=JSON.parse(await f.text());const p=data.kind==='lityfied-project'&&data.project?[data.project]:data.kind==='lityfied-backup'?data.projects:[];if(!Array.isArray(p)||!p.length)throw Error('Not a Lityfied project export');let added=0;for(const item of p.slice(0,20)){if(!item||!item.title||!Array.isArray(item.shots)||!item.shots.length)continue;const imported={...item,id:rnd(),title:safeText(item.title,85),concept:safeText(item.concept,2500),type:safeText(item.type,40),style:safeText(item.style,40),shots:item.shots.slice(0,250).map(sh=>({id:rnd(),scene:safeText(sh.scene,110),lens:safeText(sh.lens,20),move:safeText(sh.move,40),duration:Math.max(1,Math.min(20,Number(sh.duration)||4)),action:safeText(sh.action,1500)})),updatedAt:new Date().toISOString(),poster:{tagline:safeText(item.poster?.tagline,180),palette:Object.hasOwn(palettes,item.poster?.palette)?item.poster.palette:'violet',type:'modern'}};store.projects.unshift(imported);store.current=imported.id;added++}if(!added)throw Error('No valid projects found');store.projects=store.projects.slice(0,40);save();show('library');toast('Imported '+added+' project(s)')}catch(e){toast('Import failed: '+e.message,true)}}
function openCmd(){const pane=$('#commandLayer');pane.classList.add('open');$('#commandSearch').value='';renderCommands('');$('#commandSearch').focus()}function closeCmd(){$('#commandLayer').classList.remove('open')}
const commands=[['New project',()=>openNew()],['Storyboard Studio',()=>show('story')],['Graphics & Poster Studio',()=>show('poster')],['Motion Teaser Maker',()=>show('teaser')],['My Project Library',()=>show('library')],['Download shot list CSV',()=>csv()],['Export screenplay',()=>fountain()],['Back up all projects',()=>exportAll()]];
function renderCommands(q){const box=$('#commandResults');box.replaceChildren();commands.filter(([label])=>label.toLowerCase().includes(q.toLowerCase())).forEach(([label,run])=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{closeCmd();run()};box.append(b)})}
$$('[data-view]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.view)));$$('[data-jump]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.jump)));
['topNew','heroNew'].forEach(id=>$('#'+id).onclick=openNew);$('#closeModal').onclick=closeNew;$('#projectModal').onclick=e=>{if(e.target===$('#projectModal'))closeNew()};$('#projectForm').onsubmit=e=>{e.preventDefault();const p=createProject({name:$('#newProjectName').value,concept:$('#newProjectConcept').value,type:$('#newProjectType').value,style:$('#newProjectStyle').value});closeNew();$('#projectForm').reset();show('story');toast('Created '+p.title+' — ready to direct')};
$('#addShot').onclick=addShot;$('#exportFountain').onclick=fountain;$('#exportShotCsv').onclick=csv;$('#posterDownload').onclick=posterDownload;['posterTitle','posterTagline','posterPalette','posterType'].forEach(id=>$('#'+id).addEventListener('input',posterChange));$('#teaserRender').onclick=makeTeaser;$('#teaserStop').onclick=()=>{renderAbort=true};$('#teaserPreview').onclick=teaserPreview;$('#teaserDuration').onchange=loadTeaser;$('#teaserMusic').onchange=e=>{musicFile=e.target.files[0]||null;toast(musicFile?'Audio selected for next export':'Audio cleared')};$('#backupAll').onclick=exportAll;$('#importButton').onclick=()=>$('#importFile').click();$('#importFile').onchange=e=>{importFile(e.target.files[0]);e.target.value=''};$('#cmdButton').onclick=openCmd;$('#commandLayer').onclick=e=>{if(e.target===$('#commandLayer'))closeCmd()};$('#commandSearch').oninput=e=>renderCommands(e.target.value);document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if($('#commandLayer').classList.contains('open'))closeCmd();else openCmd()}if(e.key==='Escape'){closeCmd();closeNew()}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();const p=current();if(p)download(slug(p.title)+'.lityfied.json',JSON.stringify({kind:'lityfied-project',version:1,project:p},null,2),'application/json');else exportAll()}});
// No service worker registration in this recovery release.
safeGet();refreshMetrics();renderProjects();loadTeaser();
// Optional recovery-key cloud library. Work remains local if the network is unavailable.
function cloudEndpoint(){return '/creator-lab/api'}
async function cloudCall(action,other={}){
  const timeout=new AbortController(),timer=setTimeout(()=>timeout.abort(),15000);
  try{const response=await fetch(cloudEndpoint(),{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:timeout.signal,body:JSON.stringify({action,...other})});
    const data=await response.json();if(!response.ok||!data.ok)throw Error(data.error||('Cloud error '+response.status));return data;
  }finally{clearTimeout(timer)}
}
function cloudLabel(message){$('#cloudStatus').textContent='☁ '+message}
function cloudControls(){ $('#cloudConnect').textContent=cloudActive?'Sync projects now':'Enable free cloud save';$('#cloudRecovery').hidden=!cloudActive;cloudLabel(cloudActive?'Private cloud backup enabled · projects also saved locally':'Your projects save on this device') }
function queueCloudSync(){if(!cloudActive)return;clearTimeout(cloudTimer);cloudTimer=setTimeout(cloudSyncCurrent,1400)}
async function cloudSyncCurrent(){
  if(!cloudActive)return;const p=current();if(!p)return;if(cloudSaving){cloudPending=true;return}cloudSaving=true;
  const snapshot=JSON.parse(JSON.stringify(p));cloudLabel('Saving '+snapshot.title+' to private cloud…');
  try{await cloudCall('save',{project:snapshot});cloudLabel('Saved '+snapshot.title+' securely · '+new Date().toLocaleTimeString())}
  catch(e){cloudLabel('Offline copy saved · cloud sync will retry');setTimeout(()=>{if(cloudActive)queueCloudSync()},12000)}
  finally{cloudSaving=false;if(cloudPending){cloudPending=false;queueCloudSync()}}
}
async function cloudMerge(){
  const remote=(await cloudCall('list')).projects||[];const map=new Map(remote.map(p=>[p.id,p]));const uploaded=[];cloudPaused=true;
  for(const local of store.projects){const saved=map.get(local.id);if(!saved||String(local.updatedAt||'')>String(saved.updatedAt||'')){map.set(local.id,local);uploaded.push(local)}}
  store.projects=[...map.values()].sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))).slice(0,40);
  if(!store.projects.some(p=>p.id===store.current))store.current=store.projects[0]?.id||null;
  save();cloudPaused=false;renderProjects();if(activeView==='story')renderShots();
  for(const project of uploaded){try{await cloudCall('save',{project})}catch(e){cloudLabel('Offline copy safe · some cloud saves need retry');return}}
  cloudLabel('Cloud library synced · '+store.projects.length+' project(s)');
}
async function enableCloud(){
  $('#cloudConnect').disabled=true;cloudLabel('Connecting private backup…');
  try{await cloudCall('start');cloudActive=true;localStorage.setItem(CLOUD_FLAG,'1');cloudControls();await cloudMerge();toast('Cloud backup enabled. Save your recovery key to protect your work.')}
  catch(e){cloudLabel('Cloud unavailable · projects are still saved on this device');toast('Cloud backup: '+e.message,true)}
  finally{$('#cloudConnect').disabled=false}
}
async function showRecovery(){
  if(!cloudActive)return;try{const data=await cloudCall('show-recovery');
    const key=data.key;const text='Your Lityfied recovery key (save somewhere private):\n\n'+key+'\n\nAnyone with this key can open your cloud projects.';
    const copy=confirm(text+'\n\nPress OK to copy it.');if(copy){if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(key);else window.prompt('Copy your recovery key:',key);toast('Recovery key copied. Store it securely.')}
  }catch(e){toast('Recovery key: '+e.message,true)}
}
async function restoreCloud(){
  const key=window.prompt('Enter your Lityfied cloud recovery key. This will merge your cloud and local projects:');if(!key)return;
  cloudLabel('Recovering library…');try{await cloudCall('recover',{key:key.trim()});cloudActive=true;localStorage.setItem(CLOUD_FLAG,'1');cloudControls();await cloudMerge();toast('Cloud library recovered on this device')}catch(e){toast(e.message,true);cloudControls()}
}
async function aiStoryboard(){
  const p=requireProject();if(!p)return;
  if(!cloudActive){const yes=confirm('AI-assisted scene generation requires a free private cloud session. Enable cloud saves first?');if(!yes)return;await enableCloud();if(!cloudActive)return}
  if(!confirm('Send your story premise and style to a third-party AI model to develop three shot ideas? Free beta: limited daily generations.'))return;
  const button=$('#aiStoryboard');button.disabled=true;cloudLabel('Developing cinematic shot ideas…');
  try{const plan=await cloudCall('ai-plan',{concept:p.concept,style:p.style,kind:p.type});
    for(const s of plan.shots){p.shots.push({id:rnd(),scene:s.scene,lens:s.lens,move:s.move,duration:s.duration,action:s.action})}p.shots=p.shots.slice(0,250);touch(p);renderShots();toast('Added '+plan.shots.length+' AI-directed shots');cloudLabel('AI scene ready · '+plan.remaining+' daily generations left');
  }catch(e){toast('AI service unavailable: '+e.message,true);cloudControls()}finally{button.disabled=false}
}
cloudActive=false;
$('#cloudConnect').textContent='Open local production planner';
$('#cloudConnect').onclick=()=>location.assign('/creator-lab/production.html');
$('#cloudRecovery').hidden=true;$('#cloudRestore').hidden=true;$('#aiStoryboard').hidden=true;
cloudLabel('Local storyboard projects stay on this device. Hosted cloud and generation are in development.');
const initialTool=new URLSearchParams(location.search).get('tool');if(['home','library','story','poster','teaser'].includes(initialTool))show(initialTool);
if(new URLSearchParams(location.search).get('start')==='1'){if(current())show('story');else openNew();}
if(location.hash.startsWith('#storyboard=')){const fragment=location.hash.slice(12);history.replaceState(null,'',location.pathname+location.search);try{if(fragment.length>120000)throw Error('Storyboard exceeds import limit');const text=decodeURIComponent(fragment);const obj=JSON.parse(text);if(obj.kind!=='lityfied-project'||!obj.project||!Array.isArray(obj.project.shots))throw Error('Invalid storyboard');if(confirm('Import this AI storyboard as a new local project?'))importFile(new Blob([text],{type:'application/json'})).then(()=>{if(current())show('story')});}catch(e){toast('Storyboard import failed: '+e.message,true);}}

})();
