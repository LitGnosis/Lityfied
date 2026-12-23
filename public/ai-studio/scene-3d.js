import * as THREE from './three-vendor/three.module.min.js';
import { GLTFExporter } from './three-vendor/GLTFExporter.js';

const jointNames=['LeftArm','RightArm','LeftLeg','RightLeg','Head'];
const safeAngle=x=>Math.max(-90,Math.min(90,Number(x)||0));
const pose=(left=0,right=0,lleg=0,rleg=0,head=0)=>[left,right,lleg,rleg,head].map(safeAngle);
const presets={
  walk:[{time:0,pose:pose(30,-30,-25,25)},{time:1,pose:pose(-30,30,25,-25)},{time:2,pose:pose(30,-30,-25,25)}],
  signal:[{time:0,pose:pose()},{time:1,pose:pose(0,-75,0,0,20)},{time:2,pose:pose(0,-35,0,0,-10)},{time:3,pose:pose()}]
};
function validateFrames(raw){
 if(!Array.isArray(raw)||raw.length<2||raw.length>25)throw Error('Use 2–25 keyframes.');
 const rows=raw.map(r=>{
  if(!r||typeof r.time!=='number'||!Number.isFinite(r.time)||r.time<0||r.time>10||!Array.isArray(r.pose)||r.pose.length!==5||r.pose.some(v=>typeof v!=='number'||!Number.isFinite(v)||v<-90||v>90))throw Error('Invalid keyframe time or joint angle.');
  return {time:r.time,pose:[...r.pose]};
 }).sort((a,b)=>a.time-b.time);
 if(rows[0].time!==0||rows.at(-1).time<.1||rows.some((f,i)=>i&&f.time===rows[i-1].time))throw Error('Start at zero, use a distinct timeline and at least 0.1 second duration.');
 return rows;
}
function qFor(index,degrees){
 const radians=THREE.MathUtils.degToRad(degrees);
 const axis=index===4?new THREE.Vector3(0,1,0):new THREE.Vector3(1,0,0);
 return new THREE.Quaternion().setFromAxisAngle(axis,radians);
}
export function clipFor(frames){
 const f=validateFrames(frames), times=f.map(x=>x.time);
 const tracks=jointNames.map((name,i)=>new THREE.QuaternionKeyframeTrack(name+'.quaternion',times,f.flatMap(x=>qFor(i,x.pose[i]).toArray())));
 return new THREE.AnimationClip('Original_Primitive_Motion',f.at(-1).time,tracks);
}
function mesh(geometry,color,name){const material=new THREE.MeshStandardMaterial({color,roughness:.43,metalness:.22});const m=new THREE.Mesh(geometry,material);m.name=name;return m;}
function makeRig(){
 const world=new THREE.Group();world.name='OriginalStudioScene';
 const figure=new THREE.Group();figure.name='LanternScoutDemo';figure.position.y=.15;world.add(figure);
 const torso=mesh(new THREE.BoxGeometry(.75,.9,.42),0x6545aa,'Torso');torso.position.y=1.4;figure.add(torso);
 const crest=mesh(new THREE.OctahedronGeometry(.19),0xe9bd70,'OriginalCrest');crest.position.set(0,1.52,.27);figure.add(crest);
 const head=new THREE.Group();head.name='Head';head.position.set(0,2.02,0);figure.add(head);
 const helmet=mesh(new THREE.SphereGeometry(.32,24,18),0x343059,'Helmet');helmet.position.y=.16;head.add(helmet);
 const eye=mesh(new THREE.BoxGeometry(.33,.07,.05),0xefe0a9,'Visor');eye.position.set(0,.18,.31);head.add(eye);
 const makeLimb=(name,x,y,length,color,isLeg)=>{
  const p=new THREE.Group();p.name=name;p.position.set(x,y,0);
  const joint=mesh(new THREE.SphereGeometry(.12,18,12),0xdda956,name+'Joint');p.add(joint);
  const segment=mesh(new THREE.BoxGeometry(isLeg?.23:.20,length,.23),color,name+'Body');segment.position.y=-length/2;p.add(segment);
  const end=mesh(new THREE.BoxGeometry(isLeg?.27:.21,isLeg?.16:.18,isLeg?.36:.24),0xdda956,name+'End');end.position.set(0,-length-.04,isLeg?.06:0);p.add(end);figure.add(p);return p;
 };
 const joints=[makeLimb('LeftArm',-.48,1.75,.65,0x6650b4,false),makeLimb('RightArm',.48,1.75,.65,0x6650b4,false),makeLimb('LeftLeg',-.2,1.03,.80,0x443872,true),makeLimb('RightLeg',.2,1.03,.80,0x443872,true),head];
 const platform=mesh(new THREE.CylinderGeometry(1.32,1.42,.14,48),0x32264d,'Platform');platform.position.y=.045;world.add(platform);
 return {world,joints,torso};
}
const el=(tag,text='',attrs={})=>{const n=document.createElement(tag);if(text)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
function download(file,data,mime){const u=URL.createObjectURL(new Blob([data],{type:mime})),a=el('a','',{href:u,download:file});a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);}
export function initThree(root){
 if(!root||root.dataset.threeInitialized==='true')return;
 root.dataset.threeInitialized='true';
 const title=el('h1','3D animation workspace'),intro=el('p','Pose an original geometric scout, play actual WebGL keyframe animation, and export an animated GLB asset. This demo is not a released franchise character. No camera, body tracking, motion capture, hosted rendering or paid AI is active.');
 const status=el('p','Initializing WebGL…',{role:'status','aria-live':'polite',class:'three-status'});
 const layout=el('div','',{class:'three-layout'}),viewport=el('div','',{class:'three-view','aria-label':'Live original 3D scene'}),panel=el('section','',{class:'three-panel'});
 layout.append(viewport,panel); root.replaceChildren(title,intro,status,layout);
 let renderer;
 try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}
 catch{status.textContent='WebGL 2 is unavailable in this browser/device. The 3D workspace cannot render here; nothing was captured or uploaded.';layout.hidden=true;return;}
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.setClearColor(0x10101c);renderer.domElement.setAttribute('aria-label','Interactive original scout in 3D');renderer.domElement.setAttribute('role','img');viewport.append(renderer.domElement);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,1,.1,100);
 const {world,joints,torso}=makeRig();scene.add(world);
 scene.add(new THREE.HemisphereLight(0xf6ecff,0x31274e,2.0));
 const light=new THREE.DirectionalLight(0xffe4c1,3.3);light.position.set(4,7,5);scene.add(light);
 const fill=new THREE.DirectionalLight(0x8676ef,1.5);fill.position.set(-4,3,-2);scene.add(fill);
 const mixer=new THREE.AnimationMixer(world);
 let playing=false, action=null, last=performance.now(), frames=structuredClone(presets.walk);
 const inputs=[], outputs=[], rows=el('ul'), time=el('input','',{type:'number',min:'0',max:'10',step:'.1',value:'0','aria-label':'Keyframe time in seconds'});
 function slider(label,min,max,value,handler){
  const wrap=el('label',label+' '),out=el('output',String(value)),input=el('input','',{type:'range',min:String(min),max:String(max),step:'1',value:String(value),'aria-label':label});wrap.append(out,input);
  input.addEventListener('input',()=>{out.textContent=input.value;handler(Number(input.value));});
  return {wrap,input,out};
 }
 const viewControls=el('div','',{class:'three-controls'});
 let orbit=30,elev=15;
 const positionCamera=()=>{const a=THREE.MathUtils.degToRad(orbit),e=THREE.MathUtils.degToRad(elev);camera.position.set(4.2*Math.cos(e)*Math.sin(a),1.25+4.2*Math.sin(e),4.2*Math.cos(e)*Math.cos(a));camera.lookAt(0,1.15,0);};
 viewControls.append(slider('View rotation',-180,180,orbit,v=>{orbit=v;positionCamera()}).wrap,slider('View elevation',5,65,elev,v=>{elev=v;positionCamera()}).wrap);
 positionCamera();
 const setPose=values=>values.forEach((v,i)=>{joints[i].quaternion.copy(qFor(i,v));if(inputs[i]){inputs[i].value=String(v);outputs[i].textContent=String(v)}});
 function stop(){playing=false;if(action){mixer.stopAllAction();action=null;}last=performance.now();}
 const controls=el('div','',{class:'three-controls'});
 jointNames.forEach((name,i)=>{
  const label=['Left arm angle','Right arm angle','Left leg angle','Right leg angle','Head turn'][i];
  const {wrap,input,out}=slider(label,-90,90,0,v=>{stop();joints[i].quaternion.copy(qFor(i,v));});controls.append(wrap);inputs.push(input);outputs.push(out);
 });
 const getPose=()=>inputs.map(x=>safeAngle(x.value));
 const loadFirst=()=>{stop();setPose(frames[0].pose);time.value=String(frames[0].time);};
 function list(){
  rows.replaceChildren(...frames.map((f,i)=>{const li=el('li');const select=el('button','Pose '+f.time+'s',{type:'button'}),remove=el('button','Remove '+f.time+'s',{type:'button','aria-label':'Remove keyframe '+f.time+' seconds'});
   select.onclick=()=>{stop();time.value=String(f.time);setPose(f.pose)};
   remove.disabled=frames.length<=2||f.time===0;remove.onclick=()=>{frames.splice(i,1);list();status.textContent='Keyframe removed.'};
   li.append(select,remove);return li}));
 }
 const walk=el('button','Walking preset',{type:'button'}),signal=el('button','Signal gesture preset',{type:'button'});
 walk.onclick=()=>{frames=structuredClone(presets.walk);loadFirst();list();status.textContent='Walking keyframes loaded.'};
 signal.onclick=()=>{frames=structuredClone(presets.signal);loadFirst();list();status.textContent='Signal gesture keyframes loaded.'};
 const add=el('button','Save current pose at time',{type:'button'});
 add.onclick=()=>{try{const t=Number(time.value);if(!Number.isFinite(t)||t<0||t>10)throw Error('Use time from 0–10 seconds.');const normalized=Math.round(t*10)/10;
  const next=frames.filter(f=>f.time!==normalized);next.push({time:normalized,pose:getPose()});frames=validateFrames(next);list();status.textContent='Pose saved at '+normalized+' seconds.';}catch(e){status.textContent=e.message;}};
 const play=el('button','Play 3D animation',{type:'button'}),pause=el('button','Pause animation',{type:'button'});
 play.onclick=()=>{try{stop();const clip=clipFor(frames);action=mixer.clipAction(clip);action.reset().play();playing=true;status.textContent='Playing '+clip.duration+' seconds of original keyframe animation.';}catch(e){status.textContent=e.message;}};
 pause.onclick=()=>{playing=false;status.textContent='Animation paused.'};
 const exportBtn=el('button','Export animated GLB',{type:'button'});
 exportBtn.onclick=async()=>{exportBtn.disabled=true;try{stop();setPose(frames[0].pose);world.updateMatrixWorld(true);const clip=clipFor(frames);
  const glb=await new GLTFExporter().parseAsync(world,{binary:true,animations:[clip],onlyVisible:true});
  if(!(glb instanceof ArrayBuffer)||glb.byteLength<1000)throw Error('No valid model was exported.');
  download('lityfied-original-animated-scout.glb',glb,'model/gltf-binary');status.textContent='Animated GLB exported ('+Math.round(glb.byteLength/1024)+' KB). Review in a compatible glTF tool before release.';
 }catch(e){status.textContent='Export failed: '+e.message;}finally{exportBtn.disabled=false;}};
 const poseExport=el('button','Download keyframes JSON',{type:'button'});poseExport.onclick=()=>download('lityfied-scout-keyframes.json',JSON.stringify({schema:'lityfied-original-3d-keyframes',version:1,frames},null,2),'application/json');
 const poseImport=el('input','',{type:'file',accept:'application/json,.json','aria-label':'Import local keyframes JSON'});
 poseImport.onchange=async()=>{try{const file=poseImport.files[0];if(!file||file.size>128*1024)throw Error('Select a local JSON file under 128 KB.');const data=JSON.parse(await file.text());if(data.schema!=='lityfied-original-3d-keyframes'||data.version!==1)throw Error('Unsupported keyframe format.');frames=validateFrames(data.frames);loadFirst();list();status.textContent='Local keyframes imported.';}catch(e){status.textContent=e.message;}finally{poseImport.value='';}};
 const color=el('input','',{type:'color',value:'#6545aa','aria-label':'Torso material color'});color.oninput=()=>torso.material.color.set(color.value);
 const colorLabel=el('label','Torso material color ');colorLabel.append(color);
 const timeLabel=el('label','Keyframe time (seconds) ');timeLabel.append(time);
 panel.append(el('h2','Camera and material'),viewControls,colorLabel,el('h2','Pose the joints'),controls,walk,signal,timeLabel,add,rows,play,pause,el('h2','Export local animation'),exportBtn,poseExport,poseImport);
 list();loadFirst();
 const resize=()=>{const w=Math.max(1,viewport.clientWidth),h=Math.max(1,viewport.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};
 const observer=new ResizeObserver(resize);observer.observe(viewport);resize();
 const render=t=>{
  if(!root.isConnected){observer.disconnect();renderer.dispose();return;}
  const dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;if(playing&&!document.hidden)mixer.update(dt);renderer.render(scene,camera);requestAnimationFrame(render);
 };
 requestAnimationFrame(render);status.textContent='Live WebGL 3D scene ready. No camera, capture or upload is enabled.';
}
if(typeof document!=='undefined'){const root=document.getElementById('three-workspace');if(root)initThree(root);}
