import{fresh,step,gateReady,trials,roof,crystals,gate,near,flip,puzzle}from'./world.mjs';
import{renderer}from'./view.mjs';
const $=s=>document.getElementById(s),canvas=$('city'),dialog=$('modal'),panel=$('panel');
let draw;try{draw=renderer(canvas);}catch{draw=null;}
let p=fresh(),yaw=0,pitch=.03,keys=new Set(),jump=false,joy=[0,0],drag=null,paused=true,active='',ticks=0,last=0,lastDraw=0,target,nearby,progress='',cue='',tune=0,did=[],run=0;
let audio=null,master=null,sound=false,timer=0,note=0;
const notes=[164.81,246.94,329.63,293.66,196,246.94,392,329.63,146.83,220,293.66,246.94,130.81,196,261.63,329.63];
function tone(hz,vol=.1,len=.18,shape='sine'){if(!sound||!audio)return;const a=audio.currentTime,o=audio.createOscillator(),v=audio.createGain();o.type=shape;o.frequency.value=hz;v.gain.setValueAtTime(.0001,a);v.gain.exponentialRampToValueAtTime(vol,a+.028);v.gain.exponentialRampToValueAtTime(.0001,a+len);o.connect(v);v.connect(master);o.start();o.stop(a+len+.02);}
function chord(){[329.63,493.88,659.25].forEach((f,i)=>setTimeout(()=>tone(f,.12,.57,'triangle'),i*80));}
$('sound').onclick=async()=>{sound=!sound;if(sound){audio??=new AudioContext();if(!master){master=audio.createGain();master.gain.value=.32;master.connect(audio.destination);}await audio.resume();}else master.gain.value=0;if(sound)master.gain.value=.32;$('sound').textContent=sound?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',sound);};
const button=(id,label)=>'<button id="'+id+'">'+label+'</button>';
function open(label,title,body){paused=true;keys.clear();joy=[0,0];$('stick').firstElementChild.style.transform='';panel.innerHTML='<p class="label">'+label+'</p><h2 id="dialog-title">'+title+'</h2>'+body;if(!dialog.open)dialog.showModal();}
function close(){run++;active='';dialog.close();paused=false;canvas.focus({preventScroll:true});}
dialog.addEventListener('cancel',e=>{e.preventDefault();if(draw)close();});
function help(){active='help';open('LITYVERSE • SOLO 3D','The Lantern Gate is dark','<p>Collect five Light Shards, earn the three guild seals, and land on five gold rooftops in order. Bring them back to the Lantern Gate.</p><p><strong>On desktop:</strong> WASD or the arrow keys to move, drag the city or use Q/R to turn, Space to jump, and E to interact.</p><p><strong>On touch:</strong> Drag the left stick to move, swipe the city to turn, and tap Jump or Use.</p>'+button('resume','Enter the City'));$('resume').onclick=close;}
function report(text){const e=$('trial-status');if(e)e.textContent=text;}
function done(q){p.badges.add(q.id);run++;chord();open('GUILD SEAL EARNED',q.name,'<p>You restored the '+q.name+' seal. Return to the city to continue your mission.</p>'+button('resume','Return to the City'));$('resume').onclick=close;}
function trial(q){
 active=q.id;const epoch=++run;
 open('GUILD TRIAL',q.name,'<p>'+q.desc+'</p><div id="trial-board"></div><p id="trial-status" aria-live="polite"></p>'+button('leave','Exit trial'));
 $('leave').onclick=close;const board=$('trial-board');
 if(q.id==='grid'){
  let tiles=puzzle(),count=0;
  const refresh=(current)=>{board.innerHTML='<div class="choices">'+tiles.map((on,i)=>'<button class="'+(on?'lit':'')+'" aria-pressed="'+on+'" aria-label="Mirror '+(i+1)+'" data-m="'+i+'">'+(on?'Lit':'Dark')+'</button>').join('')+'</div>'+button('retry','Reset mirrors');
  board.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.m);tiles=flip(tiles,i);count++;tone(360+i*22);if(tiles.every(Boolean))done(q);else refresh(i);});
  $('retry').onclick=()=>{tiles=puzzle();count=0;refresh();};if(current!==undefined)board.querySelector('[data-m="'+current+'"]')?.focus();report(count+' moves • '+tiles.filter(Boolean).length+' of 9 mirrors lit');};
  refresh();
 }
 if(q.id==='echo'){
  let round=0,idx=0,ready=false,seq=[];
  board.innerHTML=button('begin','Show sequence')+'<div class="choices choice-echo">'+['Amber','Jade','Violet','Pearl'].map((v,i)=>'<button data-e="'+i+'" disabled>'+v+'</button>').join('')+'</div>';
  const cells=[...board.querySelectorAll('[data-e]')],freq=[329,392,494,659];
  $('begin').onclick=()=>{
   $('begin').disabled=true;ready=false;idx=0;cells.forEach(b=>b.disabled=true);
   seq=Array.from({length:3+round},(_,i)=>([1,3,0,2,1][i]+round)%4);
   report('Watch the lanterns: round '+(round+1)+' of 3.');
   seq.forEach((k,i)=>{setTimeout(()=>{if(run!==epoch)return;cells.forEach(b=>b.classList.remove('flash'));cells[k].classList.add('flash');tone(freq[k]);},200+i*530);setTimeout(()=>{if(run===epoch)cells[k].classList.remove('flash');},560+i*530);});
   setTimeout(()=>{if(run!==epoch)return;ready=true;cells.forEach(b=>b.disabled=false);cells[0].focus();report('Repeat the '+seq.length+' lanterns in order.');},200+seq.length*530);
  };
  cells.forEach((b,k)=>b.onclick=()=>{if(!ready)return;tone(freq[k]);if(seq[idx++]!==k){ready=false;cells.forEach(c=>c.disabled=true);$('begin').disabled=false;$('begin').focus();report('Pattern broke. Watch it again and retry this round.');return;}
   if(idx===seq.length){round++;ready=false;if(round===3){done(q);return;}cells.forEach(c=>c.disabled=true);$('begin').disabled=false;$('begin').focus();report('Correct. Start the next round when ready.');}
  });
  report('Three rounds. A wrong lantern restarts only that round.');$('begin').focus();
 }
 if(q.id==='pulse'){
  let hits=0,miss=0,start=performance.now(),lock=0,where=0;
  const targetAt=[.46,.69,.36,.57,.78,.27];let center=targetAt[0];
  board.innerHTML='<div class="meter" aria-label="Timing meter"><span class="target"></span><span class="needle"></span></div>'+button('strike','Strike');
  const m=board.querySelector('.target'),n=board.querySelector('.needle');let width=.31;
  function pulse(now){if(run!==epoch)return;const pos=((now-start)/1750)%2;where=pos<=1?pos:2-pos;n.style.left=(where*100)+'%';m.style.left=(center-width/2)*100+'%';m.style.width=width*100+'%';requestAnimationFrame(pulse);}
  requestAnimationFrame(pulse);
  $('strike').onclick=()=>{const now=performance.now();if(now<lock)return;lock=now+380;
   if(Math.abs(where-center)<=width/2){tone(320+hits*63,.15,.23,'triangle');hits++;if(hits===6)return done(q);center=targetAt[hits];width=Math.max(.23,.31-hits*.015);report('Strike '+hits+' of 6 landed.');}
   else {tone(126,.14,.35,'triangle');miss++;if(miss>=3){hits=0;miss=0;center=targetAt[0];width=.31;report('Three misses. The sequence restarted.');}else report('Off beat • '+hits+' of 6 hits, '+miss+' of 3 misses.');}
  };
  report('Wait until the needle enters the green window. Six strikes to restore the seal.');$('strike').focus();
 }
}
function interact(){
 if(paused)return;
 if(near(p,gate,2.15)){if(!gateReady(p)){tone(146);cue='The gate still needs all five shards, three seals and five rooftops.';return;}
  p.wins=true;chord();open('CITY RESTORED','The Lantern Gate is lit','<p>You awakened the City of Illumination: five Light Shards, three guild seals, and the full rooftop course.</p>'+button('resume','Keep exploring')+' '+button('replay','Start a fresh mission'));$('resume').onclick=close;$('replay').onclick=()=>{p=fresh();yaw=0;close();};return;
 }
 if(nearby)trial(nearby);
}
function ret(){p.x=0;p.y=0;p.z=12;p.v=0;p.on=true;yaw=0;cue='';canvas.focus({preventScroll:true});}
$('reset').onclick=ret;$('pause').onclick=()=>{if(draw)help();};$('act').onclick=interact;$('jump').onclick=()=>{if(!paused){jump=true;canvas.focus({preventScroll:true});}};
const playable=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyR','Space','KeyE'];
addEventListener('keydown',e=>{if(dialog.open||e.target instanceof HTMLButtonElement||e.target instanceof HTMLAnchorElement)return;if(!playable.includes(e.code))return;e.preventDefault();if(e.code==='KeyE'&&!e.repeat)interact();else if(e.code==='Space'&&!e.repeat)jump=true;else keys.add(e.code);});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{keys.clear();joy=[0,0];$('stick').firstElementChild.style.transform='';});
const stick=$('stick');let finger=null;
function position(e){const b=stick.getBoundingClientRect(),x=(e.clientX-b.left-b.width/2)/(b.width*.38),z=(e.clientY-b.top-b.height/2)/(b.height*.38),m=Math.max(1,Math.hypot(x,z));joy=[x/m,z/m];stick.firstElementChild.style.transform='translate('+joy[0]*b.width*.31+'px,'+joy[1]*b.height*.31+'px)';}
stick.addEventListener('pointerdown',e=>{if(paused||finger!==null)return;finger=e.pointerId;stick.setPointerCapture(finger);position(e);});stick.addEventListener('pointermove',e=>{if(finger===e.pointerId)position(e);});for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,e=>{if(e.pointerId===finger){finger=null;joy=[0,0];stick.firstElementChild.style.transform='';}});
canvas.addEventListener('pointerdown',e=>{if(paused||drag)return;drag=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(drag?.[0]!==e.pointerId)return;yaw-=(e.clientX-drag[1])*.008;pitch=Math.max(-.06,Math.min(.43,pitch+(e.clientY-drag[2])*.004));drag=[e.pointerId,e.clientX,e.clientY];});
for(const e of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(e,x=>{if(drag?.[0]===x.pointerId)drag=null;});
const down=(...k)=>+k.some(v=>keys.has(v));
const dirs=['N','NE','E','SE','S','SW','W','NW'];
function update(now){
 const dt=last?Math.min(.033,(now-last)/1000):0;last=now;
 if(!paused){
  yaw+=(down('KeyR')-down('KeyQ'))*dt*1.78;
  let axis={x:down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')+joy[0],z:down('KeyW','ArrowUp')-down('KeyS','ArrowDown')-joy[1]};
  const old=[p.shards.size,p.checkpoint];step(p,axis,yaw,jump,dt);jump=false;
  if(p.shards.size!==old[0]||p.checkpoint!==old[1]){chord();cue='';}
  if(sound&&now>timer){tone(notes[note++%notes.length],.12,.53,'triangle');timer=now+446;}
  if(now-lastDraw>16){draw(p,yaw,pitch,now/1000,Math.abs(axis.x)+Math.abs(axis.z)>.08);lastDraw=now;}
  nearby=trials.find(q=>near(p,q,2.4));
  let s=p.shards.size+' / 5 Light Shards • '+p.badges.size+' / 3 Guild Seals • '+p.checkpoint+' / 5 Rooftops';
  if(s!==progress){progress=s;$('progress').textContent=s;}
  if(p.shards.size<5){target=crystals.filter(q=>!p.shards.has(q.i)).sort((a,b)=>Math.hypot(p.x-a.x,p.z-a.z)-Math.hypot(p.x-b.x,p.z-b.z))[0];target={...target,name:'Light Shard'};}
  else if(p.badges.size<3)target=trials.find(q=>!p.badges.has(q.id));
  else if(p.checkpoint<5)target={...roof[p.checkpoint],name:'Rooftop '+(p.checkpoint+1)};
  else target={...gate,name:'Lantern Gate'};
  $('position').textContent='City grid '+p.x.toFixed(1)+', '+p.z.toFixed(1)+' • Elevation '+p.y.toFixed(1)+' m';
  const compass=dirs[(Math.round(Math.atan2(target.x-p.x,p.z-target.z)*4/Math.PI)+8)%8],facing=dirs[(Math.round(yaw*4/Math.PI)+80)%8],distance=Math.round(Math.hypot(target.x-p.x,target.z-p.z));
  $('way').textContent=p.wins?'Gate restored • Free exploration':target.name+' · '+distance+' m '+compass+' · Facing '+facing;
  $('prompt').textContent=near(p,gate,2.15)?(p.wins?'Gate restored':gateReady(p)?'Press E or Use to restore the Lantern Gate':cue||'Lantern Gate • Mission incomplete'):nearby?(p.badges.has(nearby.id)?'Replay '+nearby.name:'Enter '+nearby.name+' • E / Use'):'';
 }
 requestAnimationFrame(update);
}
if(draw){canvas.dataset.renderer='webgl';canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();open('GRAPHICS INTERRUPTED','WebGL was interrupted','<p>Reload this page to restart the city.</p>'+button('reload','Reload'));$('reload').onclick=()=>location.reload();});draw(p,yaw,pitch,0,false);help();requestAnimationFrame(update);}
else{open('RENDERER UNAVAILABLE','WebGL is unavailable','<p>This 3D adventure needs WebGL. Enable hardware acceleration or try a browser that supports WebGL.</p><a href="/universe/arcade.html">Back to the Arcade</a>');}
