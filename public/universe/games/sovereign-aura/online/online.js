'use strict';
(()=>{
 const $=id=>document.getElementById(id),canvas=$('arena'),ctx=canvas.getContext('2d',{alpha:false}),keys=new Set();
 const W=960,H=640;let room='',token='',seq=0,active=false,loopId=0,inflightToken='',errors=0,dodge=false,pointer=null,joy={x:0,y:0},state=null,previous=null,received=0,roundTrip=0,opening=false;
 function status(text){$('status').textContent=text}
 function lobby(text){$('lobbyStatus').textContent=text}
 async function request(body,auth=''){
  const headers={'Content-Type':'application/json'};if(auth)headers.Authorization='Bearer '+auth;
  // Opening an invitation can tolerate a slower connection. Keep active poll
  // and leave deadlines unchanged: this is not a promise of low match latency.
  const wait=body.action==='create'||body.action==='join'?12000:3000;
  const ac=new AbortController(),timeout=setTimeout(()=>ac.abort(),wait);
  try{
   const r=await fetch('/api/aura-room',{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ac.signal});
   const result=await r.json();if(!r.ok){const e=new Error(typeof result.error==='string'?result.error:'Room unavailable.');e.status=r.status;throw e}
   return result
  }finally{clearTimeout(timeout)}
 }
 function buttons(disabled){$('create').disabled=disabled;$('joinForm').querySelector('button').disabled=disabled}
 function clearInput(){keys.clear();dodge=false;pointer=null;joy={x:0,y:0};$('knob').style.transform='translate(0px,0px)'}
 async function open(action,code){
  if(opening||active)return;
  opening=true;buttons(true);lobby('Checking the invitation service…');
  const patience=setTimeout(()=>lobby(action==='create'?'Still creating your private room. Please wait…':'Still joining your friend’s room. Please wait…'),3000);
  try{
   const r=await request(action==='create'?{action}:{action,room:code});
   room=r.room;token=r.token;state=r.state;seq=0;errors=0;active=true;previous=null;received=performance.now();roundTrip=0;
   $('lobby').hidden=true;$('match').hidden=false;$('inviteBox').hidden=action!=='create';$('invite').value=action==='create'?room:'';
   canvas.focus({preventScroll:true});update();schedule()
  }catch(e){
   if(e.name==='AbortError')lobby(action==='create'?'Room creation timed out. No automatic retry. If a room was opened without a code reaching you, it will expire; try again manually.':'Joining timed out. No automatic retry. Ask your friend for a fresh invitation if the original is no longer available.');
   else lobby(e.message||'Invitation service unavailable.');
  }
  finally{clearTimeout(patience);opening=false;buttons(false)}
 }
 // An invitation is a short-lived room code, not a bearer seat token.
 // The fragment never reaches the server/referrer; strip it once prefilled.
 const inviteCode=/^#invite=([A-Za-z0-9_-]{24})$/.exec(location.hash)?.[1];
 if(inviteCode){$('joinCode').value=inviteCode;history.replaceState(null,'',location.pathname+location.search);lobby('Invitation loaded. Confirm Join room to connect.');}
 $('copyLink').addEventListener('click',async()=>{
  const code=$('invite').value;
  if(!/^[A-Za-z0-9_-]{24}$/.test(code))return;
  const link=location.origin+location.pathname+'#invite='+code;
  try{await navigator.clipboard.writeText(link);status('Private invitation link copied. Share it directly with your opponent.');}
  catch{$('invite').select();status('Clipboard unavailable. Copy and send the invitation code manually.');}
 });
 $('create').addEventListener('click',()=>open('create'));
 $('joinForm').addEventListener('submit',e=>{e.preventDefault();const code=$('joinCode').value.trim();if(!/^[A-Za-z0-9_-]{24}$/.test(code)){lobby('Enter the full invitation code.');return}open('join',code)});
 $('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('invite').value);status('Invitation code copied.')}catch{$('invite').select();status('Select and copy the invitation code manually.')}});
 function movement(){const x=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0),y=(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0);let dx=x||joy.x,dy=y||joy.y,mag=Math.max(1,Math.hypot(dx,dy));return {x:dx/mag,y:dy/mag}}
 function schedule(delay=250){clearTimeout(loopId);if(active)loopId=setTimeout(poll,delay)}
 async function poll(){
  if(!active||inflightToken===token)return;const currentToken=token;inflightToken=token;const started=performance.now();
  try{
   const d=dodge;dodge=false;const r=await request({action:'poll',room,seq:seq++, ...movement(),dodge:d},token);
   if(!active||token!==currentToken)return;
   previous=state;state=r.state;received=performance.now();roundTrip=received-started;errors=0;update();
   if(state.phase==='finished'||state.phase==='disconnected'){active=false;token='';room='';clearInput()}
  }catch(e){if(!active||token!==currentToken)return;errors++;if(e.status===404||errors>=3){active=false;token='';room='';clearInput();$('dash').disabled=true;status('Connection ended. Start a new invitation room.')}else status('Connection interrupted; retrying…')}
  finally{
   // Never let an old room's in-flight response alter the new room's timer.
   if(inflightToken===currentToken)inflightToken='';
   if(active&&token===currentToken)schedule(Math.max(125,250-(performance.now()-started)))
  }
 }
 function update(){
  if(!state)return;const p=state.players[state.me],r=state.players[1-state.me];
  $('timer').textContent=String(Math.ceil(state.time));$('score').textContent=String(p.score);$('aura').textContent=String(p.aura);$('rival').textContent=r?String(r.score):'—';
  $('dash').disabled=state.phase!=='playing'||p.cooldown>.05;$('dash').textContent=p.cooldown>.05?'DODGE · '+p.cooldown.toFixed(1)+'s':'DODGE · READY';
  if(state.phase==='waiting')status('Waiting for your friend to join. Share only this room code.');
  else if(state.phase==='playing'){$('inviteBox').hidden=true;status('Live 2-player match. You are '+(state.me===0?'gold':'violet')+'.'+(roundTrip>700?' Slow connection: input may lag.':''))}
  else if(state.phase==='finished')status(p.score===(r?.score??-1)?'Match finished: tie.':p.score>(r?.score??-1)?'Match finished: you won.':'Match finished: rival won.');
  else status('Opponent disconnected or left. Start a new room.');
 }
 $('leave').addEventListener('click',async()=>{
  const oldRoom=room,oldToken=token;active=false;clearTimeout(loopId);clearInput();room='';token='';state=null;previous=null;
  $('match').hidden=true;$('lobby').hidden=false;$('invite').value='';$('joinCode').value='';lobby('Room left. Create or join a new private room.');
  if(oldRoom&&oldToken)try{await request({action:'leave',room:oldRoom},oldToken)}catch{}
 });
 const movementKeys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'];
 window.addEventListener('keydown',e=>{if(!active||state?.phase!=='playing')return;if(movementKeys.includes(e.code)){e.preventDefault();keys.add(e.code)}if(e.code==='Space'&&!e.repeat&&document.activeElement?.tagName!=='BUTTON'){e.preventDefault();dodge=true}},{passive:false});
 window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',clearInput);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput()});
 $('dash').addEventListener('click',()=>{if(active&&state?.phase==='playing'){dodge=true;canvas.focus({preventScroll:true})}});
 const stick=$('stick'),well=stick.querySelector('.well');
 function stickMove(e){const b=well.getBoundingClientRect(),max=b.width*.34,dx=e.clientX-b.x-b.width/2,dy=e.clientY-b.y-b.height/2,scale=Math.min(1,max/Math.max(1,Math.hypot(dx,dy)));joy={x:dx*scale/max,y:dy*scale/max};$('knob').style.transform='translate('+dx*scale+'px,'+dy*scale+'px)'}
 stick.addEventListener('pointerdown',e=>{if(!active||state?.phase!=='playing'||pointer!==null)return;e.preventDefault();pointer=e.pointerId;stick.setPointerCapture(pointer);stickMove(e)});
 stick.addEventListener('pointermove',e=>{if(pointer===e.pointerId)stickMove(e)});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(ev,e=>{if(pointer===e.pointerId){pointer=null;joy={x:0,y:0};$('knob').style.transform='translate(0px,0px)'}});
const arenaArt=document.createElement('canvas');arenaArt.width=W;arenaArt.height=H;const scenery=arenaArt.getContext('2d');
function buildArena(){
 const g=scenery.createRadialGradient(W*.52,H*.44,40,W*.52,H*.44,620);g.addColorStop(0,'#301f52');g.addColorStop(.6,'#111e3a');g.addColorStop(1,'#03091b');scenery.fillStyle=g;scenery.fillRect(0,0,W,H);
 for(let i=0;i<180;i++){const x=(i*197.34)%W,y=(i*61.53)%H;scenery.fillStyle=i%13===0?'#f6e1bc90':'#abbbf038';scenery.fillRect(x,y,i%13===0?2:1,1)}
 scenery.save();scenery.translate(W/2,H/2);for(let r=80;r<560;r+=80){scenery.strokeStyle='#a096d52f';scenery.lineWidth=1;scenery.beginPath();scenery.arc(0,0,r,0,Math.PI*2);scenery.stroke();for(let i=0;i<36;i++){const ang=i*Math.PI/18;scenery.strokeStyle=i%6===0?'#d1bb795c':'#838eca38';scenery.beginPath();scenery.moveTo(Math.cos(ang)*(r-5),Math.sin(ang)*(r-5));scenery.lineTo(Math.cos(ang)*(r+5),Math.sin(ang)*(r+5));scenery.stroke()}}
 for(let i=0;i<12;i++){const ang=i*Math.PI/6;scenery.rotate(ang);scenery.strokeStyle='#9b71ce20';scenery.beginPath();scenery.moveTo(0,0);scenery.lineTo(550,0);scenery.stroke();scenery.rotate(-ang)}
 scenery.strokeStyle='#b2bfe470';scenery.lineWidth=2;for(let i=0;i<12;i++){scenery.save();scenery.rotate(i*Math.PI/6);scenery.beginPath();scenery.moveTo(195,0);scenery.lineTo(225,-12);scenery.lineTo(255,0);scenery.lineTo(225,12);scenery.closePath();scenery.stroke();scenery.restore()}
 scenery.fillStyle='#dbc2f019';scenery.font='700 44px system-ui';scenery.textAlign='center';scenery.fillText('THE ORBIT',0,15);scenery.restore();
 scenery.strokeStyle='#a6c6ec90';scenery.lineWidth=2;scenery.strokeRect(9,9,W-18,H-18);
 for(const [x,y,dx,dy] of [[15,15,1,1],[W-15,15,-1,1],[15,H-15,1,-1],[W-15,H-15,-1,-1]]){scenery.beginPath();scenery.moveTo(x+dx*56,y);scenery.lineTo(x+dx*9,y);scenery.lineTo(x,y+dy*9);scenery.lineTo(x,y+dy*56);scenery.strokeStyle='#f3d68c';scenery.lineWidth=3;scenery.stroke()}
}
buildArena();
function background(){ctx.drawImage(arenaArt,0,0)}


 function paint(t){
  if(!$('match').hidden&&state){
   background();
   for(const o of state.orbs){ctx.fillStyle=o.value===3?'#f7d58d':'#b2fae6';const r=o.value===3?8:5;ctx.beginPath();ctx.moveTo(o.x,o.y-r);ctx.lineTo(o.x+r*.6,o.y);ctx.lineTo(o.x,o.y+r);ctx.lineTo(o.x-r*.6,o.y);ctx.closePath();ctx.fill()}
   const alpha=Math.min(1,(t-received)/250);
   for(let i=0;i<state.players.length;i++){
    const p=state.players[i],old=previous?.players[i]||p,x=old.x+(p.x-old.x)*alpha,y=old.y+(p.y-old.y)*alpha,r=13+Math.min(52,Math.sqrt(p.aura)*3.5),c=i===0?'#f6d780':'#b9a0fa';
    const halo=ctx.createRadialGradient(x,y,r*.2,x,y,r*1.5);halo.addColorStop(0,c+'80');halo.addColorStop(1,c+'00');ctx.fillStyle=halo;ctx.beginPath();ctx.arc(x,y,r*1.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();if(p.shield){ctx.strokeStyle='#fff';ctx.setLineDash([5,6]);ctx.beginPath();ctx.arc(x,y,r+5,0,Math.PI*2);ctx.stroke();ctx.setLineDash([])}
    ctx.save();ctx.translate(x,y);
    const dx=p.x-old.x,dy=p.y-old.y;ctx.rotate(Math.hypot(dx,dy)>.2?Math.atan2(dy,dx)+Math.PI/2:(i===0?Math.PI/2:-Math.PI/2));
    const metal=ctx.createLinearGradient(-r*.6,-r*.6,r*.6,r*.6);metal.addColorStop(0,'#d7eaff');metal.addColorStop(.32,c);metal.addColorStop(.63,'#3c3a70');metal.addColorStop(1,'#13162d');
    ctx.fillStyle=metal;ctx.strokeStyle=c;ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(0,-r*.72);ctx.lineTo(r*.2,-r*.20);ctx.lineTo(r*.65,r*.36);ctx.lineTo(r*.33,r*.4);ctx.lineTo(0,r*.16);ctx.lineTo(-r*.33,r*.4);ctx.lineTo(-r*.65,r*.36);ctx.lineTo(-r*.2,-r*.20);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    const close=state.players.length===2&&Math.hypot(state.players[0].x-state.players[1].x,state.players[0].y-state.players[1].y)<110;
    ctx.fillStyle=c;ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillText((i===state.me?'YOU':'RIVAL')+' · '+p.aura,x,close&&i!==state.me?Math.min(H-12,y+r+24):Math.max(18,y-r-13))
   }
  }
  requestAnimationFrame(paint)
 }
 requestAnimationFrame(paint);
})();


