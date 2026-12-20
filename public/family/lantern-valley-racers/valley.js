(()=>{'use strict';
const colors=['#e29739','#517bd0','#548c53'];
const routes=[
 {name:'Daisy Lane',distance:740,theme:'daisy',rivals:[25.6,25],line:[0,1,2,1,0,2,1,2,0,1,0,2,1,2,0,1],types:['puddle','leaves','puddle','leaves'],step:42,from:74},
 {name:'Peach Orchard',distance:810,theme:'peach',rivals:[25.8,25.1],line:[1,2,1,0,2,1,0,1,2,0,2,1,0,1,2,0,1],types:['basket','leaves','basket','puddle'],step:44,from:67}
];
const obstaclesFor=course=>{
 const r=routes[course];
 return r.line.map((lane,i)=>({lane,kind:r.types[i%r.types.length],z:r.from+i*r.step}));
};
function seed(course=0){
 return {course,route:routes[course],obstacles:obstaclesFor(course),mode:'ready',time:0,lane:1,distance:0,height:0,velocity:0,slow:0,hops:0,moves:0,bumps:0,note:'',flash:0,
 rivals:[{name:'Bubbles',lane:0,distance:0,done:null},{name:'Sprout',lane:2,distance:0,done:null}],finish:null};
}
function move(g,command){
 if(g.mode!=='running')return false;
 if(command==='left'||command==='right'){
  const to=Math.max(0,Math.min(2,g.lane+(command==='left'?-1:1)));
  if(to===g.lane)return false;
  g.lane=to;g.moves++;return true;
 }
 if(command==='jump'&&g.height===0){g.height=.001;g.velocity=5.4;g.hops++;g.moves++;return true}
 return false;
}
function next(g,dt){
 if(g.mode!=='running')return;
 const old=g.distance,t=g.time;g.time+=dt;g.slow=Math.max(0,g.slow-dt);g.flash=Math.max(0,g.flash-dt);
 if(g.height||g.velocity){g.velocity-=12*dt;g.height=Math.max(0,g.height+g.velocity*dt);if(!g.height)g.velocity=0}
 g.distance=Math.min(g.route.distance,g.distance+(g.slow?12:31)*dt);
 for(const a of g.obstacles){
  if(a.z>old&&a.z<=g.distance&&a.lane===g.lane){
   if(g.height>.33){g.note='Nice hop!';g.flash=1.25}
   else {g.slow=1.56;g.bumps++;g.note='A little bump. You can keep going!';g.flash=1.45}
  }
 }
 for(let i=0;i<2;i++){
  const r=g.rivals[i];if(r.done!==null)continue;
  if(Math.floor(t/3.2)!==Math.floor(g.time/3.2))r.lane=((Math.floor(g.time/3.2)+(i?1:0))%3);
  r.distance=Math.min(g.route.distance,r.distance+(g.route.rivals[i]+.55*Math.sin(g.time*.6+i))*dt);
  if(r.distance===g.route.distance)r.done=g.time;
 }
 if(g.distance===g.route.distance){g.finish=g.time;g.mode='finished'}
}
const place=g=>g.moves===0?null:1+g.rivals.filter(r=>r.done!==null&&r.done<(g.finish??g.time)).length;

const $=id=>document.getElementById(id),cv=$('world'),ctx=cv.getContext('2d'), W=840,H=425;
let g=seed(),last=performance.now(),smoothed=1,mute=true,audio;
const placeText=['first','second','third'];
const status=x=>$('status').textContent=x;
const shapes=Array.from({length:22},(_,i)=>({x:(i*251)%W,y:100+((i*71)%100),size:9+i%7}));
function bell(hz){
 if(mute)return;
 try{audio??=new AudioContext();void audio.resume();const t=audio.currentTime,o=audio.createOscillator(),v=audio.createGain();
 o.type='sine';o.frequency.value=hz;v.gain.setValueAtTime(.001,t);v.gain.exponentialRampToValueAtTime(.06,t+.025);v.gain.exponentialRampToValueAtTime(.001,t+.17);o.connect(v);v.connect(audio.destination);o.start(t);o.stop(t+.18)}catch{}
}
function choose(){
 g=seed(Number($('course').value));smoothed=1;
 $('course-name').textContent=g.route.name;mode('ready');
}
function mode(s){
 g.mode=s;$('go').disabled=s==='running'||s==='paused';$('course').disabled=s==='running'||s==='paused';
 $('pause').disabled=s==='ready'||s==='finished';$('pause').textContent=s==='paused'?'Resume':'Pause';
 $('result').hidden=s!=='finished';$('go').textContent=s==='finished'?'Ride again':'Start ride';
 if(s==='ready')status('A gentle race. Enjoy either trail. There’s no timer.');
 if(s==='running')status('Your cart is moving. Steer or hop.');
 if(s==='paused')status('Ride paused. You can take a break.');
 if(s==='finished'){
  const p=place(g),text=p===null?'You reached the finish. Try steering or hopping on your next ride!':p===1?'You finished first. Nice riding!':'You finished the trail in '+placeText[p-1]+' place. Nice riding!';
  $('result').textContent=text;$('result').hidden=false;status('Choose either trail or ride again.');bell(610);
  $('go').focus({preventScroll:true});
 }
}
function command(c){if(move(g,c))bell(c==='jump'?520:315)}
$('course').onchange=choose;$('go').onclick=()=>{choose();mode('running');bell(430)};
function pause(){if(g.mode==='running')mode('paused');else if(g.mode==='paused')mode('running')}
$('pause').onclick=pause;
$('rules').onclick=()=>{if(g.mode==='running')mode('paused');$('help').showModal()};
for(const [id,c] of [['left','left'],['right','right'],['hop','jump']])$(id).onclick=()=>command(c);
$('sound').onclick=()=>{mute=!mute;$('sound').textContent=mute?'Sound off':'Sound on';$('sound').setAttribute('aria-pressed',String(!mute));bell(460)};
const full=()=>document.fullscreenElement||document.body.dataset.focus==='true';
function fullUI(){$('view').textContent=full()?'Exit full screen':'Full screen';$('view').setAttribute('aria-pressed',String(Boolean(full())))}
$('view').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if(full())delete document.body.dataset.focus;else try{await document.documentElement.requestFullscreen()}catch{document.body.dataset.focus='true'}fullUI()};
document.addEventListener('fullscreenchange',fullUI);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&g.mode==='running')mode('paused')});
const keys={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump'};
document.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'&&document.body.dataset.focus==='true'){delete document.body.dataset.focus;fullUI();return}
 if(e.key==='p'||e.key==='P'){e.preventDefault();if(!e.repeat)pause();return}
 const c=keys[e.key]??keys[e.key.toLowerCase()];
 if(c&&g.mode==='running'){if(e.key===' '&&e.target instanceof HTMLButtonElement)return;e.preventDefault();if(!e.repeat)command(c)}
});
function oval(x,y,rx,ry,c){ctx.beginPath();ctx.fillStyle=c;ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill()}
function poly(a,c){ctx.beginPath();ctx.fillStyle=c;for(let i=0;i<a.length;i++)i?ctx.lineTo(a[i][0],a[i][1]):ctx.moveTo(a[i][0],a[i][1]);ctx.closePath();ctx.fill()}
function draw(){
 const orchard=g.course===1,z=g.distance;
 smoothed+=(g.lane-smoothed)*.20;
 const middle=W*.5+Math.sin(z*.009)*26,horizon=135;
 function v(a,lane=1){const d=Math.max(-6,a-z),k=Math.max(.08,1/(1+(d+6)*.018));return {x:middle+(W*.5-middle)*k+(lane-1)*224*k,y:horizon+283*k,k}}
 ctx.fillStyle=orchard?'#fce3bd':'#c8eafa';ctx.fillRect(0,0,W,H);
 oval(680,71,42,42,orchard?'#ffbd5b':'#ffde78');
 for(const [x,y,r] of [[120,77,27],[221,51,23],[516,80,22]]) {oval(x,y,r*1.6,r*.55,'#fff8eb');oval(x-r*.15,y-r*.25,r*.7,r*.56,'#fff8eb')}
 poly([[0,147],[86,114],[155,143],[291,92],[460,139],[587,102],[771,139],[840,105],[840,270],[0,270]],orchard?'#d19576':'#8fbc99');
 poly([[0,158],[167,125],[310,165],[466,129],[607,162],[751,127],[840,154],[840,425],[0,425]],orchard?'#d9b46e':'#b5d988');
 for(const s of shapes){
  if(orchard){
   ctx.fillStyle='#7e5f47';ctx.fillRect(s.x,s.y+14,5,25);
   oval(s.x+2,s.y+13,s.size*1.45,s.size,'#8c9f67');
   oval(s.x+7,s.y+12,4,4,'#eb9971');oval(s.x-5,s.y+15,4,4,'#ffbc78');
  }else{for(let j=0;j<4;j++)oval(s.x+Math.cos(j*Math.PI/2)*s.size*.26,s.y+25+Math.sin(j*Math.PI/2)*s.size*.26,3,3,'#fff9d9');oval(s.x,s.y+25,2.6,2.6,'#eac14d')}
 }
 function ribbon(a,b,l,r,c){const p=v(a,l),q=v(b,l),u=v(b,r),w=v(a,r);poly([[p.x,p.y],[q.x,q.y],[u.x,u.y],[w.x,w.y]],c)}
 ribbon(z-6,z+230,-.51,2.51,orchard?'#a57a5c':'#8b9d54');ribbon(z-6,z+230,-.47,2.47,orchard?'#e5ba8d':'#e6ce9b');
 for(let n=Math.floor((z+220)/13)*13;n>=z-7;n-=13){for(const lane of [.5,1.5])ribbon(n,n+6,lane-.011,lane+.011,'#fff1d0')}
 function kart(p,index,height=0,label=''){
  const s=53*p.k,y=p.y-height*48*p.k,ink=colors[index];
  oval(p.x,p.y+3,s*.57,s*.13,'#6c685875');
  ctx.beginPath();ctx.fillStyle=ink;ctx.roundRect(p.x-s*.56,y-s*.49,s*1.12,s*.42,Math.max(2,s*.11));ctx.fill();
  ctx.beginPath();ctx.fillStyle='#fff0ca';ctx.roundRect(p.x-s*.31,y-s*.70,s*.60,s*.26,Math.max(2,s*.08));ctx.fill();
  oval(p.x-s*.38,y-s*.075,s*.13,s*.135,'#4b5544');oval(p.x+s*.38,y-s*.075,s*.13,s*.135,'#4b5544');
  if(label&&p.k>.19){ctx.textAlign='center';ctx.fillStyle='#1f382d';ctx.font='bold '+Math.max(12,20*p.k)+'px system-ui';ctx.fillText(label,p.x,y-s*.85)}
 }
 const queue=g.obstacles.filter(o=>o.z>=z-6&&o.z<=z+150);
 for(let i=0;i<2;i++){const r=g.rivals[i];if(r.distance>=z-6&&r.distance<=z+150)queue.push({z:r.distance,lane:r.lane,kind:'rival',idx:i})}
 if(g.route.distance<=z+170)queue.push({z:g.route.distance,lane:1,kind:'finish'});
 queue.sort((a,b)=>b.z-a.z);
 for(const item of queue){
  const p=v(item.z,item.lane),s=47*p.k;
  if(item.kind==='rival'){kart(p,item.idx+1,0,g.rivals[item.idx].name+' · Computer');continue}
  if(item.kind==='finish'){for(let i=0;i<10;i++)ribbon(item.z,item.z+3,-.45+i*.29,-.45+(i+1)*.29,i%2?'#fff2ce':'#709565');continue}
  if(item.kind==='puddle'){oval(p.x,p.y-s*.1,s*.75,s*.21,'#80bfcc');oval(p.x-s*.13,p.y-s*.125,s*.35,s*.065,'#c2eaf0')}
  if(item.kind==='leaves'){oval(p.x,p.y-s*.14,s*.70,s*.19,'#aa784b');for(let l=0;l<4;l++)oval(p.x+(l-1.5)*s*.27,p.y-s*(.18+(l%2)*.07),s*.19,s*.09,l%2?'#8f9c61':'#d2a14e')}
  if(item.kind==='basket'){ctx.fillStyle='#ba7e56';ctx.fillRect(p.x-s*.48,p.y-s*.42,s*.96,s*.37);for(let j=0;j<4;j++)oval(p.x+(j-1.5)*s*.20,p.y-s*.45,s*.12,s*.15,'#ed9d73')}
 }
 kart(v(z+7,smoothed),0,g.height,'You');
}
function frame(t){
 const previous=g.mode;next(g,Math.min(.04,(t-last)/1000));last=t;
 if(previous==='running'&&g.mode==='finished')mode('finished');
 const reading=Math.floor(g.distance)+' / '+g.route.distance+' m';if($('progress').textContent!==reading)$('progress').textContent=reading;
 const ahead=g.obstacles.find(o=>o.lane===g.lane&&o.z>g.distance&&o.z-g.distance<64);
 const note=g.mode==='ready'?'Choose a trail and take a little ride.':g.mode==='paused'?'Paused.':g.mode==='finished'?'Finished! Both trails are still open.':g.flash?g.note:ahead?'A '+(ahead.kind==='leaves'?'pile of leaves':ahead.kind)+' ahead. Hop or steer around it.':'The path is clear.';
 if($('notice').textContent!==note)$('notice').textContent=note;
 draw();requestAnimationFrame(frame);
}
choose();requestAnimationFrame(frame);

})();
