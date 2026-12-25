'use strict';
(() => {
const canvas=document.querySelector('#race'), ctx=canvas.getContext('2d'), W=960,H=540,horizon=202;
const $=id=>document.getElementById(id), keys=new Set(), keyboardKeys=new Set(), pointerActions=new Map(), message=$('message');
const P=globalThis.FogDriftProgress;
let course=P.COURSES[0],checkpoints=0,chain=1,eventUntil=0,records={},remember=false;
const recordStatus=$('record-status');
function refreshKeys(){keys.clear();keyboardKeys.forEach(k=>keys.add(k));pointerActions.forEach(k=>keys.add(k));document.querySelectorAll('[data-action]').forEach(b=>b.classList.toggle('active',keys.has(b.dataset.action)))}
function clearKeys(){keyboardKeys.clear();pointerActions.clear();refreshKeys()}
function saveRecords(){if(!remember)return;try{localStorage.setItem(P.STORAGE_KEY,P.serialize(records));recordStatus.textContent='Personal results remembered on this browser only.'}catch{remember=false;$('remember-records').checked=false;recordStatus.textContent='Browser storage unavailable. Results stay in this visit.'}}
function showRecord(){const r=records[course.id]||P.ZERO;$('best-score').textContent=r.score.toLocaleString()+' pts';$('best-detail').textContent=r.distance.toLocaleString()+' m · '+(r.fastest===null?'no clear yet':'best clear '+P.clock(r.fastest))+' · ×'+r.chain+' chain';}
try{const saved=P.deserialize(localStorage.getItem(P.STORAGE_KEY));if(saved){records=saved;remember=true;$('remember-records').checked=true;recordStatus.textContent='Personal results remembered on this browser only.'}}catch{}
$('remember-records').addEventListener('change',()=>{remember=$('remember-records').checked;if(remember)saveRecords();else{try{localStorage.removeItem(P.STORAGE_KEY)}catch{}recordStatus.textContent='Results stay in this visit.'}});
$('clear-records').addEventListener('click',()=>{records={};remember=false;$('remember-records').checked=false;try{localStorage.removeItem(P.STORAGE_KEY)}catch{}showRecord();recordStatus.textContent='Personal results cleared.'});
function feedback(kind,text){const e=$('race-event');if(kind==='shard'&&!e.hidden&&e.dataset.kind!=='shard'&&t<eventUntil)return;e.dataset.kind=kind;e.textContent=text;e.hidden=false;eventUntil=t+1.35}
function hideFeedback(){const e=$('race-event');e.hidden=true;e.textContent='';eventUntil=0}
let state='ready', t=0, x=0, distance=0, speed=0, boost=100, fog=0, score=0, combo=1, objects=[], nextSpawn=45, last=performance.now(), muted=true, audio=null;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const bend=d=>.68*Math.sin(d/150)+.27*Math.sin(d/71);
function sound(freq,seconds=.14,type='sine'){
 if(muted)return;try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});const a=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(freq,a);o.frequency.exponentialRampToValueAtTime(Math.max(50,freq*.62),a+seconds);g.gain.setValueAtTime(.065,a);g.gain.exponentialRampToValueAtTime(.001,a+seconds);o.connect(g);g.connect(audio.destination);o.start();o.stop(a+seconds)}catch{}
}
function show(msg){message.textContent=msg;message.hidden=!msg}
function prepare(start=false){state=start?'racing':'ready';course=P.courseFor($('circuit').value);last=performance.now();t=0;x=0;distance=0;speed=start?23:0;boost=100;fog=0;score=0;combo=1;chain=1;checkpoints=0;objects=[];nextSpawn=35;clearKeys();hideFeedback();$('distance-progress').max=course.distance;$('circuit').disabled=start;$('pause').disabled=!start;$('pause').textContent='Pause';$('restart').textContent=start?'Restart race':'Start race';show(start?'':'Ready. Start race.');showRecord();render();if(start)sound(350,.2)}
function reset(){prepare(true)}
$('circuit').addEventListener('change',()=>{if(state==='ready'||state==='over')prepare()});
function pause(){if(state==='racing'){state='paused';clearKeys();$('pause').textContent='Resume';show('Paused')}else if(state==='paused'){state='racing';$('pause').textContent='Pause';show('');last=performance.now()}}
function end(msg,cleared=false){state='over';clearKeys();hideFeedback();$('pause').disabled=true;$('circuit').disabled=false;$('restart').textContent='Race again';const done=P.result(records,course.id,{score,distance,time:t,cleared,chain});records=done.records;showRecord();saveRecords();show(msg+' • '+Math.floor(score).toLocaleString()+' pts'+(cleared?' • '+P.clock(t):'')+(done.newBest?' • Personal best!':done.newTime?' • Fastest clear!':''));sound(cleared?520:120,.45,'triangle')}
function spawn(){while(nextSpawn<distance+250&&nextSpawn<course.distance){objects.push(P.obstacle(course,nextSpawn));nextSpawn+=course.gap}}
function update(dt){t+=dt;const steering=(keys.has('right')?1:0)-(keys.has('left')?1:0), drifting=keys.has('drift')&&Math.abs(steering)>0, boosted=keys.has('boost')&&boost>0;
 const curve=bend(distance), target=boosted?course.boostSpeed:course.cruise;
 if(boosted)boost=clamp(boost-dt*course.drain,0,100);
 else if(drifting&&Math.abs(curve)>.2){boost=clamp(boost+dt*13,0,100);score+=dt*14*combo}
 else boost=clamp(boost+dt*2.5,0,100);
 x=clamp(x+(steering*(drifting?1.35:1.0)-curve*.46)*dt,-1.23,1.23);
 const off=Math.abs(x)>.94;
 speed+=( (off?18:target)-speed )*Math.min(1,dt*2.3);
 const old=distance;distance=Math.min(course.distance,distance+dt*speed);score+=(distance-old)*.18;
 fog=clamp(fog+dt*(off?course.offFog:speed<30?course.slowFog:boosted?-11:-course.clearFog),0,100);
 if(off)combo=1;
 spawn(); for(const o of objects){if(!o.hit&&o.z>=old&&o.z<distance){o.hit=true; if(Math.abs(x-o.lane)<.23){if(o.type==='shard'){const earned=100*combo;score+=earned;combo=Math.min(9,combo+1);chain=Math.max(chain,combo);boost=clamp(boost+10,0,100);feedback('shard','SHARD +'+earned+' • ×'+combo);sound(620,.15,'triangle')}else{speed*=.5;fog=clamp(fog+25,0,100);combo=1;feedback('barrier','BARRIER HIT • VEIL +25');sound(100,.24,'sawtooth')}} else if(o.type==='shard')combo=1}}
 objects=objects.filter(o=>o.z>distance-10);
 if(fog>=100){end('The veil caught you');return;}
 const reached=Math.min(3,P.checkpoint(distance,course));if(reached>checkpoints){checkpoints=reached;score+=150;fog=clamp(fog-8,0,100);feedback('checkpoint','CHECKPOINT '+checkpoints+'/3 • +150 • VEIL −8');sound(460,.18,'triangle')}
 if(distance>=course.distance){end('Sector cleared',true);return;}
 if(eventUntil&&t>=eventUntil)hideFeedback();
}
function point(z,lane=0){const q=clamp(1-z/250,0,1), p=q*q, y=horizon+(H-horizon)*p, half=28+440*p;const c=W/2+(bend(distance+z)-bend(distance))*130*q+(bend(distance+z))*210*(1-q);return{x:c+lane*half,y,half,p}}
function poly(points,fill){ctx.fillStyle=fill;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill()}
function roadStrip(z1,z2,from,to,color){poly([point(z1,from),point(z1,to),point(z2,to),point(z2,from)],color)}
// Render-only, deterministic city geometry. No gameplay, collision or network changes.
const backdrop=document.createElement('canvas');backdrop.width=W;backdrop.height=H;
const bg=backdrop.getContext('2d');
function buildCity(){
 const sky=bg.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#02071e');sky.addColorStop(.23,'#291753');sky.addColorStop(.54,'#744765');sky.addColorStop(.8,'#14263f');sky.addColorStop(1,'#060c20');bg.fillStyle=sky;bg.fillRect(0,0,W,H);
 const glow=bg.createRadialGradient(710,106,6,710,106,220);glow.addColorStop(0,'#ffb9709e');glow.addColorStop(.38,'#d25b8950');glow.addColorStop(1,'#00000000');bg.fillStyle=glow;bg.fillRect(0,0,W,300);
 for(let i=0;i<140;i++){let x=(i*149.73)%W,y=(i*61.37)%158;bg.fillStyle=i%11===0?'#fff3cf99':'#cecaff44';bg.fillRect(x,y,i%11===0?2:1,i%11===0?2:1)}
 bg.save();bg.beginPath();bg.arc(710,104,55,0,Math.PI*2);bg.clip();const sun=bg.createLinearGradient(0,49,0,159);sun.addColorStop(0,'#ffdf9e');sun.addColorStop(1,'#e26ca7');bg.fillStyle=sun;bg.fillRect(654,47,114,114);for(let i=0;i<6;i++){bg.fillStyle='#302044';bg.fillRect(652,107+i*8,116,2+i*.8)}bg.restore();
 for(let layer=0;layer<3;layer++){const base=horizon+13+layer*10;for(let i=0;i<35;i++){const x=i*38-50+(layer*21),w=15+(i*17+layer*13)%31,h=28+(i*47+layer*51)%((layer+2)*34);const y=base-h;bg.fillStyle=['#262649','#172037','#0c1830'][layer];bg.fillRect(x,y,w,h);bg.fillStyle=['#423b64','#263653','#1c3548'][layer];bg.fillRect(x+w*.71,y,3,h);if(i%4===0){bg.fillRect(x+w*.5,y-13,2,13);bg.fillStyle='#f7a9be';bg.fillRect(x+w*.5,y-15,2,2)}for(let row=8;row<h-5;row+=9)for(let col=5;col<w-3;col+=6){if((i+row+col+layer)%4===0)continue;bg.fillStyle=(i+col)%5===0?'#f7c78677':(i+row)%3===0?'#6ec4d489':'#786db570';bg.fillRect(x+col,y+row,2,4)}}}
 // Elevated deck silhouette and city haze.
 const haze=bg.createLinearGradient(0,horizon-35,0,horizon+100);haze.addColorStop(0,'#ea97b600');haze.addColorStop(.6,'#936a9c35');haze.addColorStop(1,'#10132600');bg.fillStyle=haze;bg.fillRect(0,horizon-35,W,135);
}
buildCity();
function render2D(){ctx.drawImage(backdrop,0,0);
 for(let i=50;i>0;i--){let z1=i*5,z2=(i-1)*5,n=Math.floor((distance+z1)/7);roadStrip(z1,z2,-1.35,1.35,n%2?'#22233e':'#1a2040');roadStrip(z1,z2,-1,1,n%2?'#262b40':'#24273a');roadStrip(z1,z2,-1.03,-.98,n%2?'#c78aff':'#6f52a8');roadStrip(z1,z2,.98,1.03,n%2?'#5dfce3':'#268c92');roadStrip(z1,z2,-1.2,-1.12,n%2?'#3b2d5b':'#271b46');roadStrip(z1,z2,1.12,1.2,n%2?'#1e4a56':'#173242');if(n%3===0){roadStrip(z1,z2,-.012,.012,'#72a6b0');roadStrip(z1,z2,-.51,-.49,'#515975');roadStrip(z1,z2,.49,.51,'#515975')}if(n%4===0){roadStrip(z1,z2,-1.31,-1.18,'#a56ce8');roadStrip(z1,z2,1.18,1.31,'#43e6dc')}}
 // Illuminated elevated roadway rails, integrated into the actual perspective.
 for(let i=45;i>0;i--){const z1=i*5,z2=(i-1)*5;for(const sign of [-1,1]){const a=point(z1,sign*1.30),b=point(z2,sign*1.30),upA=4+35*a.p,upB=4+35*b.p;ctx.lineWidth=1+3*b.p;ctx.strokeStyle=sign<0?'#8b73be':'#4eaaa9';ctx.beginPath();ctx.moveTo(a.x,a.y-upA);ctx.lineTo(b.x,b.y-upB);ctx.stroke();if(Math.floor((distance+z1)/9)!==Math.floor((distance+z2)/9)){ctx.strokeStyle=sign<0?'#ba9bf0':'#8cf1e6';ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x,b.y-upB);ctx.stroke()}}}
 for(const o of [...objects].sort((a,b)=>b.z-a.z)){const z=o.z-distance;if(z<0||z>250||o.hit)continue;const p=point(z,o.lane),s=2+22*p.p;ctx.save();ctx.translate(p.x,p.y-s*.8);ctx.shadowBlur=10*p.p;ctx.shadowColor=o.type==='shard'?'#5dfce3':'#ff9a57';if(o.type==='shard'){poly([{x:0,y:-s},{x:s*.65,y:0},{x:0,y:s},{x:-s*.65,y:0}],'#91fff5');poly([{x:0,y:-s},{x:0,y:s},{x:-s*.65,y:0}],'#5084a4')}else{ctx.fillStyle='#ffb66b';ctx.fillRect(-s,-s,s*2,s);ctx.fillStyle='#291a32';ctx.fillRect(-s*.7,-s*.7,s*1.4,s*.26)}ctx.restore()}
 // Instrumented original wedge vehicle.
 const player=point(15,x), ry=H-65, rx=player.x, tilt=((keys.has('right')?1:0)-(keys.has('left')?1:0))*.10;
 ctx.save();ctx.translate(rx,ry);ctx.rotate(tilt);ctx.fillStyle='#020612aa';ctx.beginPath();ctx.ellipse(0,14,68,15,0,0,7);ctx.fill();if(keys.has('boost')&&boost>0&&state==='racing'){poly([{x:-16,y:15},{x:16,y:15},{x:0,y:64}],'#76ffe6')}
 // Mirrored aerodynamic body, rear diffuser, wheel housings and glass canopy.
 const paint=ctx.createLinearGradient(-52,-30,52,30);paint.addColorStop(0,'#1d314d');paint.addColorStop(.24,'#5767a8');paint.addColorStop(.43,'#c2a5fa');paint.addColorStop(.57,'#745ac1');paint.addColorStop(.82,'#282d6e');paint.addColorStop(1,'#141b3d');
 ctx.fillStyle='#080c1d';ctx.fillRect(-50,2,15,23);ctx.fillRect(35,2,15,23);
 ctx.shadowColor='#a783ff';ctx.shadowBlur=12;
 poly([{x:-54,y:13},{x:-40,y:-15},{x:-18,y:-32},{x:18,y:-32},{x:40,y:-15},{x:54,y:13},{x:39,y:27},{x:-39,y:27}],paint);ctx.shadowBlur=0;
 poly([{x:-24,y:-14},{x:-14,y:-26},{x:14,y:-26},{x:24,y:-14},{x:18,y:0},{x:-18,y:0}],'#111c3e');
 poly([{x:-19,y:-15},{x:-12,y:-23},{x:12,y:-23},{x:19,y:-15},{x:-3,y:-7}],'#badff55e');
 poly([{x:-43,y:0},{x:-24,y:4},{x:-20,y:21},{x:-40,y:16}],'#1b214e');poly([{x:43,y:0},{x:24,y:4},{x:20,y:21},{x:40,y:16}],'#1b214e');
 ctx.fillStyle='#0c1429';ctx.fillRect(-43,16,86,9);ctx.shadowColor='#6ffff2';ctx.shadowBlur=14;ctx.fillStyle='#cbfff7';ctx.fillRect(-41,10,24,4);ctx.fillRect(17,10,24,4);ctx.shadowColor='#ff6888';ctx.fillStyle='#ff9aba';ctx.fillRect(-11,18,22,3);ctx.shadowBlur=0;
 ctx.strokeStyle='#ad9aff';ctx.lineWidth=.8;ctx.strokeRect(-7,7,14,8);ctx.restore();
 const veil=ctx.createLinearGradient(0,H*(.76-fog*.004),0,H);veil.addColorStop(0,'rgba(116,99,164,0)');veil.addColorStop(1,'rgba(162,144,188,'+(.12+fog*.006)+')');ctx.fillStyle=veil;ctx.fillRect(0,horizon,W,H-horizon);
}
function writeText(id,value){const node=$(id),next=String(value);if(node.textContent!==next)node.textContent=next}
function updateHUD(){writeText('score',Math.floor(score));writeText('combo','×'+combo);writeText('speed',Math.round(speed*3.6)+' km/h');$('boost').value=boost;$('fog').value=fog;const d=Math.floor(distance);if($('distance-progress').value!==d)$('distance-progress').value=d;writeText('run-distance',d+' / '+course.distance+' m');writeText('run-stage','Checkpoint '+checkpoints+' / 3 · Finish at '+course.distance+' m');writeText('run-clock',P.clock(t));}
const viewButton=$('view-mode'),viewStatus=$('view-status');
let threeRenderer=null,wants3D=true,viewEpoch=0,frameId=0,alive=true,lastDrawState='';
function modeUI(mode,message){canvas.dataset.renderMode=mode;viewButton.setAttribute('aria-pressed',String(mode==='webgl2'));viewButton.textContent=mode==='webgl2'?'Use 2D view':'Enable 3D view';viewStatus.textContent=message;viewButton.disabled=false;}
function release3D(){viewEpoch++;if(threeRenderer){try{threeRenderer.dispose()}catch{}threeRenderer=null;}}
async function enhance(){
 const token=++viewEpoch;viewButton.disabled=true;viewStatus.textContent='Checking local WebGL2…';
 try{
  const mod=await import('../shared/three-game-renderer.mjs');if(token!==viewEpoch||!alive||!wants3D)return;
  threeRenderer=mod.createFogDrift3D(canvas);if(!threeRenderer)throw Error('WebGL2 unavailable');
  modeUI('webgl2','3D perspective view · same race rules');render();
 }catch{if(token===viewEpoch){release3D();wants3D=false;modeUI('canvas2d','2D compatibility view · 3D unavailable');render();}}
}
function render(){
 if(threeRenderer){
  const ok=threeRenderer.draw({time:t,distance,x,speed,boost,fog,objects,steering:(keys.has('right')?1:0)-(keys.has('left')?1:0),boosting:keys.has('boost')&&boost>0&&state==='racing'});
  if(ok){updateHUD();return;}release3D();wants3D=false;modeUI('canvas2d','2D compatibility view · 3D renderer stopped');
 }
 render2D();updateHUD();
}
viewButton.addEventListener('click',()=>{if(threeRenderer){wants3D=false;release3D();modeUI('canvas2d','2D compatibility view');render();}else{wants3D=true;enhance();}});

const map={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',' ':'drift',Shift:'boost'};
window.addEventListener('keydown',e=>{if(e.target.closest?.('input,textarea,select,[contenteditable]'))return;if(e.key.toLowerCase()==='r'&&!e.repeat){e.preventDefault();reset();return}if(e.key.toLowerCase()==='p'&&!e.repeat){pause();return}const k=map[e.key]||map[e.key.toLowerCase()];if(k){if(e.target.closest?.('button,a')&&e.key===' ')return;e.preventDefault();if(state==='racing'){keyboardKeys.add(k);refreshKeys()}}});
window.addEventListener('keyup',e=>{const k=map[e.key]||map[e.key.toLowerCase()];if(k){keyboardKeys.delete(k);refreshKeys()}});
document.querySelectorAll('[data-action]').forEach(b=>{const k=b.dataset.action;const stop=e=>{pointerActions.delete(e.pointerId);refreshKeys()};b.addEventListener('pointerdown',e=>{e.preventDefault();if(state!=='racing')return;try{b.setPointerCapture(e.pointerId)}catch{}pointerActions.set(e.pointerId,k);refreshKeys()});for(const n of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,stop)});
window.addEventListener('blur',()=>{clearKeys();if(state==='racing')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='racing')pause()});
$('restart').addEventListener('click',e=>{reset();e.currentTarget.blur()});$('pause').addEventListener('click',e=>{pause();e.currentTarget.blur()});$('mute').addEventListener('click',()=>{muted=!muted;$('mute').setAttribute('aria-pressed',String(muted));$('mute').textContent=muted?'Sound off':'Sound on';sound(500,.1)});
function frame(now){if(!alive)return;const dt=clamp((now-last)/1000,0,.05);last=now;if(state==='racing')update(dt);if(!document.hidden&&(state==='racing'||state!==lastDrawState)){render();lastDrawState=state;}frameId=requestAnimationFrame(frame)}
window.addEventListener('pagehide',()=>{alive=false;cancelAnimationFrame(frameId);release3D();if(audio){audio.close().catch(()=>{});audio=null;}});
window.addEventListener('pageshow',e=>{if(e.persisted&&!alive){alive=true;last=performance.now();lastDrawState='';if(wants3D)enhance();frameId=requestAnimationFrame(frame);}});
showRecord();modeUI('canvas2d','2D compatibility view');frameId=requestAnimationFrame(frame);enhance();
})();


