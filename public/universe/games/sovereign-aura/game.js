import {WIDTH,HEIGHT,MATCH,RECHARGE,createMatch,radius,step} from './game-core.js';
const canvas=document.querySelector('#arena'),ctx=canvas.getContext('2d',{alpha:false});
const $=id=>document.getElementById(id);
const overlay=$('intro'),intro=overlay.querySelector('.intro-copy'),startBtn=$('start'),pauseBtn=$('pause'),muteBtn=$('mute'),restartBtn=$('restart'),dashBtn=$('dash');
const timer=$('timer'),scoreEl=$('score'),auraEl=$('aura'),bestEl=$('best'),status=$('status'),knob=$('knob'),stick=$('stick');
let state=createMatch(),mode='ready',muted=false,best=0,requestedDodge=false,joystick={x:0,y:0},pointerId=null,particles=[];
let lastTime=0,audio=null;
const keys=new Set(), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
try{const stored=Number(localStorage.getItem('lityfied.sovereign-aura.best.v1'));if(Number.isFinite(stored)&&stored>=0&&stored<1e8)best=stored}catch{}
bestEl.textContent=String(best);
function sound(type){
 if(muted)return;
 try {
  audio ||= new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state==='suspended')return;
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='sine';o.frequency.setValueAtTime(type==='pickup'?630:type==='dodge'?250:130,t);o.frequency.exponentialRampToValueAtTime(type==='pickup'?970:type==='dodge'?410:90,t+.12);g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.0001,t+.15);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.16);
 }catch{}
}
function unlockAudio(){if(!muted)try{audio ||= new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}}
function updateHUD(){
 timer.textContent=String(Math.ceil(state.time));scoreEl.textContent=String(state.player.score);auraEl.textContent=String(state.player.aura);bestEl.textContent=String(best);
 const ready=state.player.cooldown<=.005;
 dashBtn.textContent=ready?'DODGE · READY':'DODGE · '+state.player.cooldown.toFixed(1)+'s';dashBtn.disabled=mode!=='play'||!ready;
 pauseBtn.disabled=mode==='ready'||mode==='ended';pauseBtn.textContent=mode==='paused'?'Resume':'Pause';
}
function clearInput(){keys.clear();pointerId=null;joystick={x:0,y:0};knob.style.transform='translate(0px,0px)';requestedDodge=false}
function begin(){state=createMatch();mode='play';particles=[];clearInput();overlay.hidden=true;unlockAudio();canvas.focus({preventScroll:true});status.textContent='Match started. Gather sparks and watch larger rivals.';updateHUD()}
function togglePause(){
 if(mode==='play'){mode='paused';clearInput();status.textContent='Paused. Press Resume or P to continue.'}
 else if(mode==='paused'){mode='play';canvas.focus({preventScroll:true});status.textContent='Match resumed.'}
 updateHUD()
}
function finish(){
 mode='ended';clearInput();if(state.player.score>best){best=state.player.score;try{localStorage.setItem('lityfied.sovereign-aura.best.v1',String(best))}catch{}}
 intro.querySelector('h2').textContent='Orbit complete.';
 intro.querySelector('p:not(.eyebrow)').textContent='You collected '+state.player.score+' points with an aura of '+state.player.aura+'. Local best: '+best+'. Enter again to improve your run.';
 startBtn.textContent='Play again';overlay.hidden=false;status.textContent='Match complete. Final score '+state.player.score+'.';updateHUD();startBtn.focus({preventScroll:true})
}
startBtn.addEventListener('click',begin);restartBtn.addEventListener('click',begin);pauseBtn.addEventListener('click',togglePause);
muteBtn.addEventListener('click',()=>{muted=!muted;muteBtn.textContent=muted?'Sound off':'Sound on';muteBtn.setAttribute('aria-pressed',String(muted));if(!muted)unlockAudio()});
dashBtn.addEventListener('click',()=>{if(mode==='play'){requestedDodge=true;canvas.focus({preventScroll:true})}});
const movementKeys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'];
window.addEventListener('keydown',e=>{
 if(e.target.closest?.('input,textarea,select,[contenteditable]'))return;
 if(e.code==='KeyR'&&!e.repeat){e.preventDefault();begin();return}
 if(mode!=='play'&&mode!=='paused')return;
 if(e.code==='KeyP'&&!e.repeat){e.preventDefault();togglePause();return}
 if(mode!=='play')return;
 if(movementKeys.includes(e.code)){e.preventDefault();keys.add(e.code)}
 if(e.code==='Space'&&!e.repeat&&document.activeElement?.tagName!=='BUTTON'){e.preventDefault();requestedDodge=true}
},{passive:false});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{if(mode==='play')togglePause();else clearInput()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')togglePause()});
const well=stick.querySelector('.well');
function stickMove(e){
 const r=well.getBoundingClientRect(),max=r.width*.34,dx=(e.clientX-r.left-r.width/2),dy=(e.clientY-r.top-r.height/2),d=Math.hypot(dx,dy),scale=d>max?max/d:1;
 joystick={x:dx*scale/max,y:dy*scale/max};knob.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)'
}
stick.addEventListener('pointerdown',e=>{if(mode!=='play'||pointerId!==null)return;e.preventDefault();pointerId=e.pointerId;stick.setPointerCapture(pointerId);stickMove(e)});
stick.addEventListener('pointermove',e=>{if(e.pointerId===pointerId)stickMove(e)});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(ev,e=>{if(e.pointerId===pointerId){pointerId=null;joystick={x:0,y:0};knob.style.transform='translate(0px,0px)'}});
function input(){
 const x=(keys.has('ArrowRight')||keys.has('KeyD')?1:0)-(keys.has('ArrowLeft')||keys.has('KeyA')?1:0),y=(keys.has('ArrowDown')||keys.has('KeyS')?1:0)-(keys.has('ArrowUp')||keys.has('KeyW')?1:0);
 const d=requestedDodge;requestedDodge=false;return {x:x||joystick.x,y:y||joystick.y,dodge:d}
}
function emit(ev){if(reduced||!Number.isFinite(ev.x)||particles.length>120)return;for(let i=0;i<6;i++){const ang=i*Math.PI/3+Math.random()*.25,s=35+Math.random()*90;particles.push({x:ev.x,y:ev.y,vx:Math.cos(ang)*s,vy:Math.sin(ang)*s,life:.44,color:ev.type==='drain'?'#ff86a7':'#f9d980'})}}
function particleStep(dt){particles=particles.filter(p=>p.life>0);for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt}}
const arenaArt=document.createElement('canvas');arenaArt.width=WIDTH;arenaArt.height=HEIGHT;const scenery=arenaArt.getContext('2d');
function buildArena(){
 const g=scenery.createRadialGradient(WIDTH*.52,HEIGHT*.44,40,WIDTH*.52,HEIGHT*.44,620);g.addColorStop(0,'#301f52');g.addColorStop(.6,'#111e3a');g.addColorStop(1,'#03091b');scenery.fillStyle=g;scenery.fillRect(0,0,WIDTH,HEIGHT);
 for(let i=0;i<180;i++){const x=(i*197.34)%WIDTH,y=(i*61.53)%HEIGHT;scenery.fillStyle=i%13===0?'#f6e1bc90':'#abbbf038';scenery.fillRect(x,y,i%13===0?2:1,1)}
 scenery.save();scenery.translate(WIDTH/2,HEIGHT/2);for(let r=80;r<560;r+=80){scenery.strokeStyle='#a096d52f';scenery.lineWidth=1;scenery.beginPath();scenery.arc(0,0,r,0,Math.PI*2);scenery.stroke();for(let i=0;i<36;i++){const ang=i*Math.PI/18;scenery.strokeStyle=i%6===0?'#d1bb795c':'#838eca38';scenery.beginPath();scenery.moveTo(Math.cos(ang)*(r-5),Math.sin(ang)*(r-5));scenery.lineTo(Math.cos(ang)*(r+5),Math.sin(ang)*(r+5));scenery.stroke()}}
 for(let i=0;i<12;i++){const ang=i*Math.PI/6;scenery.rotate(ang);scenery.strokeStyle='#9b71ce20';scenery.beginPath();scenery.moveTo(0,0);scenery.lineTo(550,0);scenery.stroke();scenery.rotate(-ang)}
 scenery.strokeStyle='#b2bfe470';scenery.lineWidth=2;for(let i=0;i<12;i++){scenery.save();scenery.rotate(i*Math.PI/6);scenery.beginPath();scenery.moveTo(195,0);scenery.lineTo(225,-12);scenery.lineTo(255,0);scenery.lineTo(225,12);scenery.closePath();scenery.stroke();scenery.restore()}
 scenery.fillStyle='#dbc2f019';scenery.font='700 44px system-ui';scenery.textAlign='center';scenery.fillText('THE ORBIT',0,15);scenery.restore();
 scenery.strokeStyle='#a6c6ec90';scenery.lineWidth=2;scenery.strokeRect(9,9,WIDTH-18,HEIGHT-18);
 for(const [x,y,dx,dy] of [[15,15,1,1],[WIDTH-15,15,-1,1],[15,HEIGHT-15,1,-1],[WIDTH-15,HEIGHT-15,-1,-1]]){scenery.beginPath();scenery.moveTo(x+dx*56,y);scenery.lineTo(x+dx*9,y);scenery.lineTo(x,y+dy*9);scenery.lineTo(x,y+dy*56);scenery.strokeStyle='#f3d68c';scenery.lineWidth=3;scenery.stroke()}
}
buildArena();
function background(){ctx.drawImage(arenaArt,0,0)}
function drawOrb(o){
 const r=o.value===3?12:7;ctx.save();ctx.translate(o.x,o.y);
 const g=ctx.createRadialGradient(0,0,1,0,0,r*2.4);g.addColorStop(0,o.value===3?'#ffe3a8':'#b9f9ee');g.addColorStop(.25,o.value===3?'#dfac50aa':'#87d9ceaa');g.addColorStop(1,'#00000000');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,r*2.4,0,Math.PI*2);ctx.fill();
 ctx.rotate(o.phase);ctx.fillStyle=o.value===3?'#ffdda1':'#c5faea';ctx.beginPath();ctx.moveTo(0,-r*.7);ctx.lineTo(r*.45,0);ctx.lineTo(0,r*.7);ctx.lineTo(-r*.45,0);ctx.closePath();ctx.fill();ctx.restore()
}
function drawAgent(a){
 const r=radius(a),isPlayer=a===state.player;
 ctx.save();ctx.translate(a.x,a.y);
 const grad=ctx.createRadialGradient(0,0,r*.16,0,0,r*1.55);grad.addColorStop(0,a.color+'70');grad.addColorStop(.65,a.color+'36');grad.addColorStop(1,a.color+'00');ctx.fillStyle=grad;ctx.beginPath();ctx.arc(0,0,r*1.55,0,Math.PI*2);ctx.fill();
 ctx.lineWidth=isPlayer?3:2;ctx.strokeStyle=a.color;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
 ctx.strokeStyle=a.color+'90';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,0,r*.76,0,Math.PI*2);ctx.stroke();
 if(a.shield>0){ctx.setLineDash([5,6]);ctx.strokeStyle='#eae0fc';ctx.beginPath();ctx.arc(0,0,r+5,0,Math.PI*2);ctx.stroke();ctx.setLineDash([])}
 // Original directional ship silhouette; same logical aura radius as before.
 const angle=Math.atan2(a.dir.y,a.dir.x);ctx.rotate(angle+Math.PI/2);
 const metal=ctx.createLinearGradient(-r*.7,-r*.7,r*.7,r*.7);metal.addColorStop(0,'#d7eaff');metal.addColorStop(.32,a.color);metal.addColorStop(.6,'#353b71');metal.addColorStop(1,'#11172e');
 ctx.fillStyle=metal;ctx.strokeStyle=a.color;ctx.lineWidth=1.6;
 ctx.beginPath();ctx.moveTo(0,-r*.72);ctx.lineTo(r*.19,-r*.23);ctx.lineTo(r*.66,r*.35);ctx.lineTo(r*.31,r*.4);ctx.lineTo(0,r*.18);ctx.lineTo(-r*.31,r*.4);ctx.lineTo(-r*.66,r*.35);ctx.lineTo(-r*.19,-r*.23);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.fillStyle='#10182d';ctx.beginPath();ctx.ellipse(0,-r*.05,r*.15,r*.24,0,0,7);ctx.fill();ctx.strokeStyle='#c4ecff';ctx.lineWidth=.8;ctx.stroke();
 ctx.fillStyle=a.color;ctx.beginPath();ctx.moveTo(-r*.16,r*.27);ctx.lineTo(0,r*.72);ctx.lineTo(r*.16,r*.27);ctx.closePath();ctx.fill();
 ctx.rotate(-angle-Math.PI/2);
 ctx.textAlign='center';ctx.fillStyle=isPlayer?'#fff1be':'#e8dff4';ctx.font=isPlayer?'700 15px system-ui':'600 13px system-ui';ctx.fillText(a.name+' · '+a.aura,0,-r-12);
 ctx.restore()
}
function render2D(){
 background();for(const o of state.orbs)drawOrb(o);
 for(const a of state.bots)drawAgent(a);drawAgent(state.player);
 for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/.44);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,2.6,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
 drawPause();
}
function drawPause(){if(mode==='paused'){ctx.fillStyle='#090616b0';ctx.fillRect(0,0,WIDTH,HEIGHT);ctx.fillStyle='#f6d780';ctx.font='700 47px system-ui';ctx.textAlign='center';ctx.fillText('PAUSED',WIDTH/2,HEIGHT/2)}}
const viewButton=$('view-mode'),viewStatus=$('view-status');
let threeRenderer=null,wants3D=true,viewEpoch=0,frameId=0,alive=true,lastDrawMode='';
function modeUI(view,message){canvas.dataset.renderMode=view;viewButton.setAttribute('aria-pressed',String(view==='webgl2'));viewButton.textContent=view==='webgl2'?'Use 2D view':'Enable 3D view';viewStatus.textContent=message;viewButton.disabled=false;}
function release3D(){viewEpoch++;if(threeRenderer){try{threeRenderer.dispose()}catch{}threeRenderer=null;}}
async function enhance(){
 const token=++viewEpoch;viewButton.disabled=true;viewStatus.textContent='Checking local WebGL2…';
 try{
  const mod=await import('../shared/three-game-renderer.mjs');if(token!==viewEpoch||!alive||!wants3D)return;
  threeRenderer=mod.createSovereignAura3D(canvas);if(!threeRenderer)throw Error('WebGL2 unavailable');
  modeUI('webgl2','3D arena view · same scoring and bounds');render();
 }catch{if(token===viewEpoch){release3D();wants3D=false;modeUI('canvas2d','2D compatibility view · 3D unavailable');render();}}
}
function render(){
 if(threeRenderer){
  if(threeRenderer.draw({state,mode,radius,particles,time:MATCH-state.time})){drawPause();return;}
  release3D();wants3D=false;modeUI('canvas2d','2D compatibility view · 3D renderer stopped');
 }
 render2D();
}
viewButton.addEventListener('click',()=>{if(threeRenderer){wants3D=false;release3D();modeUI('canvas2d','2D compatibility view');render();}else{wants3D=true;enhance();}});

function loop(t){
 if(!alive)return;const dt=lastTime?Math.min(.05,(t-lastTime)/1000):1/60;lastTime=t;
 if(mode==='play'){
  step(state,input(),dt);particleStep(dt);
  for(const ev of state.events){
   if(ev.type==='pickup'||ev.type==='dodge'||ev.type==='drain'){sound(ev.type);emit(ev)}
   if(ev.type==='drain')status.textContent='Rival contact drained '+ev.value+' aura. Collect sparks or dodge.';
   if(ev.type==='dodge')status.textContent='Dodge activated. Recharge in 2.5 seconds.';
  }
  if(state.ended)finish();else updateHUD();
 }
 if(!document.hidden&&(mode==='play'||mode!==lastDrawMode)){render();lastDrawMode=mode;}frameId=requestAnimationFrame(loop)
}
window.addEventListener('pagehide',()=>{alive=false;cancelAnimationFrame(frameId);release3D();if(audio){audio.close().catch(()=>{});audio=null;}});
window.addEventListener('pageshow',e=>{if(e.persisted&&!alive){alive=true;lastTime=0;lastDrawMode='';if(wants3D)enhance();frameId=requestAnimationFrame(loop);}});
modeUI('canvas2d','2D compatibility view');updateHUD();frameId=requestAnimationFrame(loop);enhance()


