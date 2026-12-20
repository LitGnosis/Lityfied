import {calibration,charts,controls,expire,finish,LEAD,press,release,session} from './score.mjs';
const $=id=>document.getElementById(id), field=$('field'), ctx=field.getContext('2d'), colors=['#ffd97e','#82e6ba','#c7a6ff','#ff95b8'], W=800,H=410, line=H*.84;
const pads=[...document.querySelectorAll('[data-pad]')], visuals=new Map(), ptr=new Map();
let game=null,state='idle',started=0,parked=0,speed=1,offset=0, audio=null,master=null,muted=false,voices=[],scheduled=new Set(),c=null,msg='',lastVisual=0,firstClear=false,secondClear=false;
const now=()=>performance.now()/1000;
const time=()=>state==='play'?(now()-started)*speed:parked;
const playTime=()=>time()-offset/1000;
const say=text=>{if(msg!==text){msg=text;$('message').textContent=text}};
const midi=n=>440*2**((n-69)/12);
function audioInit(){
 if(muted)return false;
 try{if(!audio){audio=new AudioContext();master=audio.createGain();master.gain.value=.54;master.connect(audio.destination)}void audio.resume();return true}catch{return false}
}
function tone(freq,when,sec,amp=.11,type='sine',end=freq){
 if(muted||!master||!audio||audio.state==='closed')return;
 const o=audio.createOscillator(),g=audio.createGain(),t=Math.max(audio.currentTime,when);o.type=type;
 o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+sec);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+Math.max(.025,sec));
 o.connect(g);g.connect(master);o.start(t);o.stop(t+sec+.03);voices.push(o);o.onended=()=>{voices=voices.filter(v=>v!==o);o.disconnect();g.disconnect()};
}
function stopAudio(){for(const voice of voices)try{voice.stop()}catch{}voices=[]}
function musicTick(t){
 if(!audio||muted||!game||state!=='play')return;
 const {chart:s}=game, tN=Math.floor((t-LEAD)/s.beat*2);
 for(let n=Math.max(0,tN-1);n<=tN+4;n++){
  const at=LEAD+n/2*s.beat;
  if(at>=game.length||at<t-.055||(at-t)/speed>.14||scheduled.has(n))continue;
  scheduled.add(n);
  const bar=Math.floor(n/8), pos=n%8, root=s.root[bar%s.root.length], synth=s.music, on=audio.currentTime+Math.max(0,(at-t)/speed);
  if(s.id==='lantern'){
   if(pos%2===0){tone(pos===0?115:92,on,.17,.16,'sine',44);tone(midi(s.scale[root]-12),on,.34,.11,'sine')}
   if(pos!==3&&pos!==7)tone(midi(s.scale[(root+[0,3,2,4,1,4,3,2][pos])%s.scale.length]),on,.25,.13,synth);
  }else{
   tone(pos%4===0?132:pos%4===2?188:5600,on,pos%2===0?.10:.035,pos%2===0?.105:.022,pos%2===0?'sine':'triangle',pos%2===0?49:3000);
   tone(midi(s.scale[(root+[0,2,4,5,4,2,1,3][pos])%s.scale.length]-(pos%2===0?12:0)),on,.115,.11,synth);
   if(pos===2||pos===6){tone(midi(s.scale[(root+2)%s.scale.length]+12),on,.16,.055,'sine');tone(midi(s.scale[(root+4)%s.scale.length]+12),on,.16,.045,'sine')}
  }
 }
 // Subtle chart-aligned cue doubles a note's onset without imitating any recording.
 for(const n of game.notes){
  const key='n'+n.id;
  if(scheduled.has(key)||n.at<t-.046||(n.at-t)/speed>.12)continue;
  scheduled.add(key);tone(midi(65+n.lane*3),audio.currentTime+Math.max(0,(n.at-t)/speed),.12,.044,'sine');
 }
}
function controlsState(){
 const playing=state==='play'||state==='paused';
 $('play').disabled=playing;$('practice').disabled=playing;$('calibrate').disabled=playing;$('song').disabled=playing;$('difficulty').disabled=playing;
 $('pause').disabled=!playing;$('restart').disabled=!playing;$('pause').textContent=state==='paused'?'Resume':'Pause';
}
function begin(practice=false){
 audioInit();stopAudio();scheduled.clear();parked=0;started=now();speed=practice?.75:1;game=session(charts[Number($('song').value)],practice,$('difficulty').value);state='play';
 $('breakdown').hidden=true;controlsState();say(practice?'Practice · 75% speed.':'Track started. Match the line.');
}
function pause(){
 if(state==='play'){parked=time();state='paused';stopAudio();scheduled.clear();say('Paused. Resume when ready.');}
 else if(state==='paused'){started=now()-parked/speed;state='play';audioInit();say('Playing.')}
 controlsState();
}
function results(){
 parked=game.length;state='results';stopAudio();controlsState();
 const f=finish(game),title=document.createElement('b'),line=document.createElement('span');
 if(!game.practice&&f.pass){
  if(game.chart.id==='lantern'){
   firstClear=true;$('song').options[1].disabled=false;$('song').options[1].textContent='Citadel Syncopation · Synthwave · 124 BPM';
  }else secondClear=true;
  $('progression').textContent=firstClear&&secondClear?'Both tracks cleared this visit. Try Expert or Master.':'Lantern Pulse cleared · Citadel Syncopation unlocked for this visit.';
 }
 title.textContent=game.practice?'Practice complete':f.pass?'Track cleared':'Track not cleared';
 line.textContent=game.rules.name+' · '+f.accuracy+'% notes hit · '+f.score+'% timing score · '+f.best+' best combo';
 $('breakdown').replaceChildren(title,line);$('breakdown').hidden=false;say(title.textContent+'. '+line.textContent);
}
function tap(lane,kind='t'){
 if(state!=='play')return false;
 if(lane!==null){visuals.set(lane,now()+.17);pads[lane].classList.add('active')}
 const hit=press(game,lane,kind,playTime());
 if(hit&&kind!=='t'&&audio)tone(570,audio.currentTime,.075,.07);
 return hit;
}
function up(lane){if(state==='play')release(game,lane,playTime())}
for(const pad of pads){
 const lane=Number(pad.dataset.pad);
 pad.onpointerdown=e=>{
  if(e.button!==0)return;e.preventDefault();pad.setPointerCapture(e.pointerId);
  ptr.set(e.pointerId,{x:e.clientX,y:e.clientY,lane});tap(lane);
 };
 pad.onpointerup=e=>{
  const p=ptr.get(e.pointerId);if(!p)return;ptr.delete(e.pointerId);
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(Math.abs(dx)>=24&&Math.abs(dx)>=Math.abs(dy)*1.25)tap(lane,dx<0?'l':'r');
  up(lane);
 };
 pad.onpointercancel=e=>{ptr.delete(e.pointerId);up(lane)};
 pad.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)tap(lane)}});
 pad.addEventListener('keyup',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();up(lane)}});
}
const keyLane=Object.fromEntries(controls.map((v,i)=>[v.toLowerCase(),i]));
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'&&document.body.dataset.focus==='true'){delete document.body.dataset.focus;view();return}
 const k=e.key.toLowerCase();
 if(k==='p'&&(state==='play'||state==='paused')){e.preventDefault();if(!e.repeat)pause();return}
 if(state!=='play')return;
 if(k in keyLane){e.preventDefault();if(!e.repeat)tap(keyLane[k]);return}
 if(k==='arrowleft'||k==='arrowright'){e.preventDefault();if(!e.repeat)tap(null,k==='arrowleft'?'l':'r')}
});
document.addEventListener('keyup',e=>{if(!document.querySelector('dialog[open]')&&e.key.toLowerCase() in keyLane)up(keyLane[e.key.toLowerCase()])});
$('swipe-left').onclick=()=>tap(null,'l');$('swipe-right').onclick=()=>tap(null,'r');
$('play').onclick=()=>begin();$('practice').onclick=()=>begin(true);$('pause').onclick=pause;$('restart').onclick=()=>begin(Boolean(game?.practice));
$('mute').onclick=()=>{
 muted=!muted;if(muted){stopAudio();if(master)master.gain.value=0}
 else if(audioInit()){master.gain.value=.54;scheduled.clear()}
 $('mute').textContent=muted?'Sound off':'Sound on';$('mute').setAttribute('aria-pressed',String(muted));
};
$('rules').onclick=()=>{if(state==='play')pause();$('help').showModal()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='play')pause()});
const full=()=>document.fullscreenElement||document.body.dataset.focus==='true';
function view(){$('view').textContent=full()?'Exit full screen':'Full screen';$('view').setAttribute('aria-pressed',String(Boolean(full())))}
$('view').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if(full())delete document.body.dataset.focus;else try{await document.documentElement.requestFullscreen()}catch{document.body.dataset.focus='true'}view()};
document.addEventListener('fullscreenchange',view);
$('calibrate').onclick=()=>{audioInit();c={start:now()+.7,step:.57,next:0,seen:new Set(),samples:[]};$('samples').textContent='0 / 8 taps';$('adjust').showModal()};
$('tap').onclick=()=>{
 if(!c)return;
 const raw=(now()-c.start)/c.step,i=Math.round(raw),delta=(raw-i)*c.step*1000;
 if(i<0||Math.abs(delta)>260||c.seen.has(i))return;
 c.seen.add(i);c.samples.push(delta);$('samples').textContent=c.samples.length+' / 8 taps';
 if(c.samples.length>=8){offset=calibration(c.samples);$('adjust').close();$('timing').textContent='Offset '+offset+' ms';say('Calibration set to '+offset+' milliseconds for this visit.')}
};
$('cancel-cal').onclick=()=>$('adjust').close();$('adjust').onclose=()=>{c=null;stopAudio()};
function paint(t){
 ctx.clearRect(0,0,W,H);
 if(!game)return;
 const position=game.chart.beat;
 for(let n=Math.max(0,Math.ceil((t-LEAD-.25)/position));n<=Math.floor((t+2-LEAD)/position);n++){
  const y=line-(LEAD+n*position-t)*220;ctx.strokeStyle=n%4===0?'#ffce8055':'#ffffff16';ctx.lineWidth=n%4===0?2:1;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();
 }
 for(const n of game.notes){
  if(!['waiting','held'].includes(n.state))continue;
  const y=line-(n.at-t)*220, end=y-n.dur*220, x=n.lane*200+20;
  if(y< -30||end>H+35)continue;
  ctx.fillStyle=colors[n.lane];ctx.globalAlpha=.86;
  if(n.dur>0){ctx.beginPath();ctx.roundRect(x+43,end,74,Math.max(13,y-end),10);ctx.fill();ctx.fillStyle='#1a122a';ctx.fillRect(x+70,end+7,20,Math.max(1,y-end-15));ctx.fillStyle=colors[n.lane]}
  ctx.beginPath();ctx.roundRect(x,y-12,159,24,8);ctx.fill();ctx.globalAlpha=1;
  ctx.fillStyle='#160e1e';ctx.font='900 17px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(n.kind==='h'?'HOLD':n.kind==='r'?'→ SWIPE':n.kind==='l'?'← SWIPE':controls[n.lane],x+80,y);
 }
}
function update(){
 const t=time(), judge=playTime();
 $('stage').dataset.clock=t.toFixed(4);
 if(state==='play'){
  expire(game,judge);musicTick(t);say(game.feedback);
  if(t>=game.length)results();
 }
 if(game){
  $('score').textContent='Score '+game.points;$('combo').textContent='Combo '+game.combo;
  const tenths=Math.floor(10*t);$('time').textContent=Math.floor(tenths/600)+':'+(tenths%600/10).toFixed(1).padStart(4,'0');
 }
 for(const [lane,end] of visuals)if(now()>end){pads[lane].classList.remove('active');visuals.delete(lane)}
 if(c){
  const r=(now()-c.start)/c.step,k=Math.floor(r);
  $('pulse').classList.toggle('flash',r>=0&&r-k<.18);
  if(audio&&c.next<=r+.13){const at=c.start+c.next*c.step;const delay=at-now();if(delay>-.045)tone(690,audio.currentTime+Math.max(0,delay),.085,.18);c.next++}
 }
 if(now()-lastVisual>.012){paint(judge);lastVisual=now()}
 requestAnimationFrame(update);
}
requestAnimationFrame(update);
