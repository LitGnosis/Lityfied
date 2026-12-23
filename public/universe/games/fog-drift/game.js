'use strict';
(() => {
const canvas=document.querySelector('#race'), ctx=canvas.getContext('2d'), W=960,H=540,horizon=202;
const $=id=>document.getElementById(id), keys=new Set(), message=$('message');
let state='ready', t=0, x=0, distance=0, speed=0, boost=100, fog=0, score=0, combo=1, objects=[], nextSpawn=45, last=performance.now(), muted=true, audio=null;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const bend=d=>.68*Math.sin(d/150)+.27*Math.sin(d/71);
function sound(freq,seconds=.14,type='sine'){
 if(muted)return;try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});const a=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.setValueAtTime(freq,a);o.frequency.exponentialRampToValueAtTime(Math.max(50,freq*.62),a+seconds);g.gain.setValueAtTime(.065,a);g.gain.exponentialRampToValueAtTime(.001,a+seconds);o.connect(g);g.connect(audio.destination);o.start();o.stop(a+seconds)}catch{}
}
function show(msg){message.textContent=msg;message.hidden=!msg}
function reset(){state='racing';t=0;x=0;distance=0;speed=23;boost=100;fog=0;score=0;combo=1;objects=[];nextSpawn=35;keys.clear();document.querySelectorAll('.active').forEach(b=>b.classList.remove('active'));$('pause').disabled=false;$('pause').textContent='Pause';$('restart').textContent='Restart race';show('');sound(350,.2)}
function pause(){if(state==='racing'){state='paused';keys.clear();document.querySelectorAll('.active').forEach(b=>b.classList.remove('active'));$('pause').textContent='Resume';show('Paused')}else if(state==='paused'){state='racing';$('pause').textContent='Pause';show('');last=performance.now()}}
function end(msg){state='over';keys.clear();$('pause').disabled=true;show(msg+' • score '+Math.floor(score));sound(120,.45,'triangle')}
function spawn(){while(nextSpawn<distance+250){let n=Math.round((nextSpawn-35)/22), lane=[0,-.48,.48,-.22,.25][n%5];objects.push({z:nextSpawn,lane,type:n%5===4?'barrier':'shard',hit:false});nextSpawn+=22}}
function update(dt){t+=dt;const steering=(keys.has('right')?1:0)-(keys.has('left')?1:0), drifting=keys.has('drift')&&Math.abs(steering)>0, boosted=keys.has('boost')&&boost>0;
 const curve=bend(distance), target=boosted?69:42;
 if(boosted)boost=clamp(boost-dt*24,0,100);
 else if(drifting&&Math.abs(curve)>.2){boost=clamp(boost+dt*13,0,100);score+=dt*14*combo}
 else boost=clamp(boost+dt*2.5,0,100);
 x=clamp(x+(steering*(drifting?1.35:1.0)-curve*.46)*dt,-1.23,1.23);
 const off=Math.abs(x)>.94;
 speed+=( (off?18:target)-speed )*Math.min(1,dt*2.3);
 const old=distance;distance+=dt*speed;score+=dt*speed*.18;
 fog=clamp(fog+dt*(off?18:speed<30?7:boosted?-11:-3),0,100);
 if(off)combo=1;
 spawn(); for(const o of objects){if(!o.hit&&o.z>=old&&o.z<distance){o.hit=true; if(Math.abs(x-o.lane)<.23){if(o.type==='shard'){score+=100*combo;combo=Math.min(9,combo+1);boost=clamp(boost+10,0,100);sound(620,.15,'triangle')}else{speed*=.5;fog=clamp(fog+25,0,100);combo=1;sound(100,.24,'sawtooth')}} else if(o.type==='shard')combo=1}}
 objects=objects.filter(o=>o.z>distance-10);if(fog>=100)end('The veil caught you');else if(distance>=2400)end('Sector cleared');
}
function point(z,lane=0){const q=clamp(1-z/250,0,1), p=q*q, y=horizon+(H-horizon)*p, half=28+440*p;const c=W/2+(bend(distance+z)-bend(distance))*130*q+(bend(distance+z))*210*(1-q);return{x:c+lane*half,y,half,p}}
function poly(points,fill){ctx.fillStyle=fill;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill()}
function roadStrip(z1,z2,from,to,color){poly([point(z1,from),point(z1,to),point(z2,to),point(z2,from)],color)}
function render(){let g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#0b102a');g.addColorStop(.36,'#41234d');g.addColorStop(.65,'#18172f');g.addColorStop(1,'#040916');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#ffb58c';ctx.beginPath();ctx.arc(733,126,45,0,Math.PI*2);ctx.fill();ctx.fillStyle='#211934';ctx.fillRect(680,126,110,8);ctx.fillRect(680,143,110,5);
 for(let i=0;i<24;i++){const b=(i*67+17)%95+18,px=i*45-40;ctx.fillStyle=i%3===0?'#292445':'#141b33';ctx.fillRect(px,horizon-b,37,b);ctx.fillStyle=i%2===0?'#6c5fa5':'#39606b';for(let j=0;j<b-10;j+=15)ctx.fillRect(px+7,horizon-b+j+5,3,5)}
 for(let i=50;i>0;i--){let z1=i*5,z2=(i-1)*5,n=Math.floor((distance+z1)/7);roadStrip(z1,z2,-1.35,1.35,n%2?'#22233e':'#1a2040');roadStrip(z1,z2,-1,1,n%2?'#262b40':'#24273a');roadStrip(z1,z2,-1.03,-.98,n%2?'#c78aff':'#6f52a8');roadStrip(z1,z2,.98,1.03,n%2?'#5dfce3':'#268c92');if(n%3===0){roadStrip(z1,z2,-.012,.012,'#72a6b0');roadStrip(z1,z2,-.51,-.49,'#515975');roadStrip(z1,z2,.49,.51,'#515975')}}
 for(const o of [...objects].sort((a,b)=>b.z-a.z)){const z=o.z-distance;if(z<0||z>250||o.hit)continue;const p=point(z,o.lane),s=2+22*p.p;ctx.save();ctx.translate(p.x,p.y-s*.8);ctx.shadowBlur=10*p.p;ctx.shadowColor=o.type==='shard'?'#5dfce3':'#ff9a57';if(o.type==='shard'){poly([{x:0,y:-s},{x:s*.65,y:0},{x:0,y:s},{x:-s*.65,y:0}],'#91fff5');poly([{x:0,y:-s},{x:0,y:s},{x:-s*.65,y:0}],'#5084a4')}else{ctx.fillStyle='#ffb66b';ctx.fillRect(-s,-s,s*2,s);ctx.fillStyle='#291a32';ctx.fillRect(-s*.7,-s*.7,s*1.4,s*.26)}ctx.restore()}
 // Instrumented original wedge vehicle.
 const player=point(15,x), ry=H-65, rx=player.x, tilt=((keys.has('right')?1:0)-(keys.has('left')?1:0))*.10;
 ctx.save();ctx.translate(rx,ry);ctx.rotate(tilt);ctx.fillStyle='#020612aa';ctx.beginPath();ctx.ellipse(0,14,68,15,0,0,7);ctx.fill();if(keys.has('boost')&&boost>0&&state==='racing'){poly([{x:-16,y:15},{x:16,y:15},{x:0,y:64}],'#76ffe6')}
 ctx.shadowColor='#a783ff';ctx.shadowBlur=12;poly([{x:-50,y:14},{x:-37,y:-12},{x:-18,y:-26},{x:18,y:-26},{x:37,y:-12},{x:50,y:14},{x:34,y:25},{x:-34,y:25}],'#765db9');ctx.shadowBlur=0;poly([{x:-20,y:-11},{x:-12,y:-21},{x:12,y:-21},{x:20,y:-11},{x:14,y:3},{x:-14,y:3}],'#111f39');ctx.fillStyle='#9affe5';ctx.fillRect(-42,10,21,4);ctx.fillRect(21,10,21,4);ctx.fillStyle='#ffcf8d';ctx.fillRect(-10,18,20,4);ctx.restore();
 const veil=ctx.createLinearGradient(0,H*(.76-fog*.004),0,H);veil.addColorStop(0,'rgba(116,99,164,0)');veil.addColorStop(1,'rgba(162,144,188,'+(.12+fog*.006)+')');ctx.fillStyle=veil;ctx.fillRect(0,horizon,W,H-horizon);
 $('score').textContent=Math.floor(score);$('combo').textContent='×'+combo;$('speed').textContent=Math.round(speed*3.6)+' km/h';$('boost').value=boost;$('fog').value=fog;
}
const map={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',' ':'drift',Shift:'boost'};
window.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='p'&&!e.repeat){pause();return}const k=map[e.key]||map[e.key.toLowerCase()];if(k){if(e.target.closest?.('button,a')&&e.key===' ')return;e.preventDefault();if(state==='racing')keys.add(k)}});
window.addEventListener('keyup',e=>{const k=map[e.key]||map[e.key.toLowerCase()];if(k)keys.delete(k)});
document.querySelectorAll('[data-action]').forEach(b=>{const k=b.dataset.action;const stop=e=>{keys.delete(k);b.classList.remove('active')};b.addEventListener('pointerdown',e=>{e.preventDefault();if(state!=='racing')return;b.setPointerCapture(e.pointerId);keys.add(k);b.classList.add('active')});for(const n of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,stop)});
window.addEventListener('blur',()=>{keys.clear();document.querySelectorAll('.active').forEach(b=>b.classList.remove('active'));if(state==='racing')pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='racing')pause()});
$('restart').addEventListener('click',e=>{reset();e.currentTarget.blur()});$('pause').addEventListener('click',e=>{pause();e.currentTarget.blur()});$('mute').addEventListener('click',()=>{muted=!muted;$('mute').setAttribute('aria-pressed',String(muted));$('mute').textContent=muted?'Sound off':'Sound on';sound(500,.1)});
function frame(now){const dt=clamp((now-last)/1000,0,.05);last=now;if(state==='racing')update(dt);render();requestAnimationFrame(frame)}requestAnimationFrame(frame);
})();
