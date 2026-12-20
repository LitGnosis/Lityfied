import {action,newRace,tick,standings,laneAt,courses} from './race.mjs';
const $=id=>document.getElementById(id), canvas=$('world'), ctx=canvas.getContext('2d'), W=960,H=540;
let g=newRace(), audio, music=false,gain,frame0=performance.now(), soundAt=0, modalResume='',last='',wins=new Set(),shown='',screenPosition=0;
const stars=Array.from({length:85},(_,i)=>[(i*601)%W,(i*117)%218,1+i%3]);
const shapes=Array.from({length:21},(_,i)=>({x: i*48-12,h:25+(i*43%99),w:22+(i*71%40)}));
const tiers=['1st','2nd','3rd','4th'];
const tones=[45,52,57,60,48,55,60,64,43,50,55,59,40,47,52,55];
function pulse(freq,now=null,len=.22,level=.085,type='triangle'){
 if(!music||!audio||!gain)return;
 const t=now??audio.currentTime,o=audio.createOscillator(),v=audio.createGain();
 o.type=type;o.frequency.value=freq;v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(level,t+.027);v.gain.exponentialRampToValueAtTime(.0001,t+len);
 o.connect(v);v.connect(gain);o.start(t);o.stop(t+len+.02);
}
$('audio').onclick=()=>{
 try{audio??=new AudioContext();gain??=audio.createGain();gain.connect(audio.destination);music=!music;gain.gain.value=music?.65:0;if(music){void audio.resume();pulse(440)}}catch{music=false}
 $('audio').setAttribute('aria-pressed',String(music));$('audio').textContent=music?'Sound on':'Sound off';
};
const full=()=>document.fullscreenElement||document.body.dataset.focus==='true';
const sizeText=()=>{$('view').textContent=full()?'Exit full screen':'Full screen';$('view').setAttribute('aria-pressed',String(Boolean(full())))};
document.addEventListener('fullscreenchange',sizeText);
$('view').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if(full())delete document.body.dataset.focus;else{try{await document.documentElement.requestFullscreen()}catch{document.body.dataset.focus='true'}}sizeText()};
function raceMode(mode){
 g.mode=mode;
 $('course').disabled=mode==='running'||mode==='paused';
 $('start').disabled=mode==='running'||mode==='paused';$('pause').disabled=mode==='ready'||mode==='finished';$('pause').textContent=mode==='paused'?'Resume':'Pause';$('reset').disabled=mode==='ready';$('finish').hidden=mode!=='finished';
 if(mode==='ready')$('summary').textContent='Ready to race. Outrun three computer opponents.';
 if(mode==='running')$('summary').textContent='Race running.';
 if(mode==='paused')$('summary').textContent='Paused. The race clock is stopped.';
 if(mode==='finished'){
  const n=standings(g).indexOf(g.player), headline=n===0?'You won '+courses[g.course].name+'!':'Race finished: '+tiers[n]+' place.';
  if(n===0){
   wins.add(g.course);
   if(g.course===0){$('course').options[1].disabled=false;$('course').options[1].textContent='Citadel Crosswind';$('medal').textContent='Lantern Crown earned · Citadel Crosswind unlocked for this session.'}
   else $('medal').textContent='Citadel Crown earned · Both courses mastered in this session.';
  }
  $('result').textContent=headline;$('detail').textContent=format(g.t)+' · '+g.player.shortcuts+' shortcuts · '+g.player.crashes+' hits';
  $('summary').textContent=headline+' Final time '+format(g.t)+'. You can race again.';
  pulse(n===0?720:220,null,.36);$('start').focus({preventScroll:true});
 }
 $('start').textContent=mode==='finished'?'Race Again':'Start Race';
}
function launch(){g=newRace(Number($('course').value));soundAt=0;screenPosition=0;last='';raceMode('running');pulse(605)}
function pause(){if(g.mode==='running')raceMode('paused');else if(g.mode==='paused')raceMode('running')}
$('course').onchange=()=>{
 const c=Number($('course').value);if(c===1&&!wins.has(0))return;
 g=newRace(c);screenPosition=0;$('course-name').textContent=courses[c].name.toUpperCase();$('race').setAttribute('aria-label',courses[c].name);raceMode('ready');
};
$('start').onclick=launch;$('pause').onclick=pause;
function showDialog(dialog){modalResume=g.mode; if(g.mode==='running')raceMode('paused');dialog.showModal()}
$('rules').onclick=()=>showDialog($('help'));$('reset').onclick=()=>showDialog($('confirm'));
$('help').onclose=()=>{if(modalResume==='running')raceMode('running')};
$('confirm').onclose=()=>{if($('confirm').returnValue==='reset')launch();else if(modalResume==='running')raceMode('running');$('confirm').returnValue=''};
function command(cmd){if(action(g,cmd))pulse(cmd==='jump'?(g.player.jumps===2?655:525):cmd==='slide'?190:295,null,.11,.06)}
for(const s of ['left','right','jump','slide'])$(s).onclick=()=>command(s);
const keys={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump',ArrowDown:'slide',s:'slide'};
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'&&document.body.dataset.focus==='true'){delete document.body.dataset.focus;sizeText();return}
 if(e.key.toLowerCase()==='p'){e.preventDefault();pause();return}
 const cmd=keys[e.key]??keys[e.key.toLowerCase()];
 if(!cmd||g.mode!=='running')return;
 if(e.key===' '&&e.target instanceof HTMLButtonElement)return;
 e.preventDefault();if(!e.repeat)command(cmd);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&g.mode==='running')pause()});
function format(t){return Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0')}
function mark(t){
 const rank=standings(g),p=g.player,n=rank.indexOf(p);
 $('position').textContent=(g.mode==='ready'?'Position —':tiers[n]+' / 4');$('clock').textContent=format(g.t);$('meter').textContent=Math.floor(p.z)+' / '+g.length+' m';
 const upcoming=g.track.find(o=>o.z>p.z&&o.z<p.z+92&&laneAt(o,g.t)===p.lane&&o.kind!=='shortcut');
 const read={crate:'Crate ahead · jump or steer',beam:'Beam ahead · slide or steer',rift:'Rift ahead · double jump or steer'};
 const announcement=g.mode==='ready'?'Start a race to enter Lantern Speedway.':g.mode==='paused'?'Paused.':g.hint?g.hit:upcoming?read[upcoming.kind]:'Gold rings mark shortcut boosts.';
 $('signal').textContent=announcement;
 if(g.hit!==last&&g.hint){last=g.hit;pulse(g.hit.startsWith('Shortcut')?770:118,null,.24)}
 const roster=rank.map((r,i)=>[r.name,i+1,Math.floor(r.z)].join(':')).join('|');
 if(shown!==roster){
  shown=roster;$('ranking').replaceChildren(...rank.map((r,i)=>{const e=document.createElement('li'),b=document.createElement('span');b.className='racer';b.textContent=(i+1)+'. '+r.name+(r===p?'':' · CPU');e.append(b,r.done!==null?'Finished':Math.floor(r.z)+' m');return e}));
 }
 if(music&&g.mode==='running'&&g.t>=soundAt){pulse(440*2**((tones[Math.floor(g.t/.37)%tones.length]-69)/12),null,.32,.08);soundAt=g.t+.37}
}
function poly(pts,color){ctx.fillStyle=color;ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()}
function draw(){
 const p=g.player,cam=p.z;screenPosition+=(p.lane-screenPosition)*.23;
 const horizon=205, center=W*.5+Math.sin(cam*.006)*46;
 function project(z,l=0){const d=Math.max(-7,z-cam), s=Math.max(.075,1/(1+(d+7)*.014));return {x:center+(W*.5-center)*s+l*232*s,y:horizon+319*s,s}};
 function shot(c,y=0){ctx.fillStyle=c;ctx.fillRect(0,y,W,H-y)}
 const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,g.course?'#0a2031':'#171130');sky.addColorStop(.49,g.course?'#42596a':'#50365a');sky.addColorStop(1,g.course?'#111b2e':'#180b2c');shot(sky);
 for(const [x,y,r] of stars){ctx.globalAlpha=.31+.3*Math.sin(x+y);ctx.fillStyle='#ffe7ad';ctx.fillRect(x,y,r,r)}ctx.globalAlpha=1;
 ctx.fillStyle=g.course?'#a6ece3':'#eeb77b';ctx.beginPath();ctx.arc(center+(g.course?-166:143),g.course?93:122,g.course?41:51,0,Math.PI*2);ctx.fill();
 poly([[0,203],[91,175],[150,200],[248,153],[333,207],[438,175],[543,212],[634,155],[711,185],[756,136],[847,175],[960,153],[960,374],[0,374]],'#312545');
 for(const s of shapes){ctx.fillStyle=g.course?'#1a2c3d':'#241830';const tower=g.course?s.h*1.75:s.h;ctx.fillRect(s.x,219-tower,s.w,tower);ctx.fillStyle='#bc8067';for(let l=8;l<s.h-8;l+=15)ctx.fillRect(s.x+5,221-l,3,2)}
 function strip(from,to,l,r,c){const a=project(from,l),b=project(to,l),d=project(to,r),e=project(from,r);poly([[a.x,a.y],[b.x,b.y],[d.x,d.y],[e.x,e.y]],c)}
 strip(cam-7,cam+320,-1.57,1.57,'#5d3e65');strip(cam-7,cam+320,-1.5,1.5,'#251f3b');
 for(let i=Math.floor((cam+310)/12)*12;i>=cam-12;i-=12) {
  for(const lane of [-.5,.5])strip(i,i+5,lane-.009,lane+.009,'#a57571');
  for(const lane of [-1.51,1.51])strip(i,i+9,lane-.016,lane+.016,'#e9a55e');
 }
 function ring(z,l,w,col,shape='short'){
  const v=project(z,l),h=w*v.s;
  ctx.strokeStyle=col;ctx.lineWidth=Math.max(2,5*v.s);ctx.beginPath();
  if(shape==='beam'){ctx.rect(v.x-h*.42,v.y-h*.75,h*.84,h*.18)}else if(shape==='finish'){ctx.rect(v.x-h,v.y-h*.21,h*2,h*.23)}else{ctx.ellipse(v.x,v.y-h*.47,h*.34,h*.47,0,0,Math.PI*2)}
  ctx.stroke();
 }
 const objects=g.track.filter(o=>o.z>cam-8&&o.z<cam+200).map(o=>({...o,lane:laneAt(o,g.t)}));
 for(const r of g.cpus)if(r.z>cam-8&&r.z<cam+195)objects.push({z:r.z,lane:r.lane,kind:'cpu',r});
 if(g.length>cam-12&&g.length<cam+220)objects.push({z:g.length,lane:0,kind:'finish'});
 objects.sort((a,b)=>b.z-a.z);
 function racer(v,col,step,height,slide,label){
  const h=62*v.s,y=v.y-height*12*v.s,z=Math.sin(step*14);ctx.globalAlpha=.44;ctx.fillStyle='#040207';ctx.beginPath();ctx.ellipse(v.x,v.y+1,h*.39,h*.09,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
  ctx.lineWidth=Math.max(3,h*.12);ctx.lineCap='round';ctx.strokeStyle=col;ctx.beginPath();ctx.moveTo(v.x,y-h*.49);ctx.lineTo(v.x-h*.16,y-h*.28);ctx.lineTo(v.x+h*.16*z,y);ctx.moveTo(v.x,y-h*.48);ctx.lineTo(v.x+h*.27,y-h*.26);ctx.lineTo(v.x-h*.16*z,y);ctx.stroke();
  ctx.fillStyle=col;ctx.beginPath();ctx.roundRect(v.x-h*.21,y-h*(slide?.56:.9),h*.42,h*(slide?.30:.57),h*.10);ctx.fill();
  ctx.fillStyle='#fff0d6';ctx.beginPath();ctx.arc(v.x,y-h*(slide?.57:.88),h*.14,0,Math.PI*2);ctx.fill();ctx.fillStyle='#241a32';ctx.fillRect(v.x+h*.03,y-h*(slide?.58:.9),h*.1,h*.07);
  if(label&&v.s>.17){ctx.font='bold '+Math.max(11,Math.round(h*.23))+'px system-ui';ctx.textAlign='center';ctx.fillStyle='#fff3da';ctx.fillText(label,v.x,y-h*1.12)}
 }
 for(const o of objects){
  const v=project(o.z,o.lane),b=43*v.s;
  if(o.kind==='cpu'){racer(v,o.r.color,g.t+o.r.pace,0,false,o.r.name+' · CPU');continue}
  if(o.kind==='finish'){ring(o.z,0,295,'#8de8e9','finish');continue}
  if(o.kind==='shortcut'){ring(o.z,o.lane,85,'#ffd364');continue}
  if(o.kind==='beam'){
   ctx.lineWidth=Math.max(1,4*v.s);ctx.strokeStyle='#f37c9b';ctx.strokeRect(v.x-b*.85,v.y-b*1.36,b*1.7,b*.38);ctx.fillStyle='#8f3157';ctx.fillRect(v.x-b*.8,v.y-b*1.2,b*1.6,b*.18);ctx.fillRect(v.x-b*.85,v.y-b*1.36,4*v.s,b*1.36);ctx.fillRect(v.x+b*.85,v.y-b*1.36,4*v.s,b*1.36);
  }else if(o.kind==='rift'){poly([[v.x-b,v.y],[v.x-b*.61,v.y-b*.33],[v.x+b*.61,v.y-b*.33],[v.x+b,v.y]],'#281536');poly([[v.x-b,v.y],[v.x-b*.61,v.y-b*.33],[v.x-b*.31,v.y-b*.18],[v.x-b*.12,v.y-b*.28],[v.x+b*.3,v.y-b*.07],[v.x+b,v.y]],'#a64fd8')}
  else{poly([[v.x-b*.63,v.y],[v.x-b*.63,v.y-b*.77],[v.x+b*.57,v.y-b*.77],[v.x+b*.57,v.y]],'#925645');ctx.strokeStyle='#ffd387';ctx.lineWidth=Math.max(1,2*v.s);ctx.strokeRect(v.x-b*.63,v.y-b*.77,b*1.2,b*.77)}
  if(o.moved){ctx.textAlign='center';ctx.font='bold '+Math.max(10,24*v.s)+'px system-ui';ctx.fillStyle='#8ee8ef';ctx.fillText('↔',v.x,v.y-b*1.6)}
 }
 racer(project(cam+14,screenPosition),p.color,g.t,p.h*2.4,Boolean(p.slide),'YOU');
}
function frame(t){
 const dt=Math.min(.04,(t-frame0)/1000);frame0=t;
 const previous=g.mode;tick(g,dt);draw();mark(t);
 if(previous!=='finished'&&g.mode==='finished')raceMode('finished');
 requestAnimationFrame(frame);
}
raceMode('ready');requestAnimationFrame(frame);
