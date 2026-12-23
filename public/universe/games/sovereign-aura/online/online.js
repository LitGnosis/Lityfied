'use strict';
(()=>{
 const $=id=>document.getElementById(id),canvas=$('arena'),ctx=canvas.getContext('2d',{alpha:false}),keys=new Set();
 const W=960,H=640;let room='',token='',seq=0,active=false,loopId=0,busy=false,errors=0,dodge=false,pointer=null,joy={x:0,y:0},state=null,previous=null,received=0;
 function status(text){$('status').textContent=text}
 function lobby(text){$('lobbyStatus').textContent=text}
 async function request(body,auth=''){
  const headers={'Content-Type':'application/json'};if(auth)headers.Authorization='Bearer '+auth;
  const ac=new AbortController(),timeout=setTimeout(()=>ac.abort(),3000);
  try{
   const r=await fetch('/api/aura-room',{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:ac.signal});
   const result=await r.json();if(!r.ok){const e=new Error(typeof result.error==='string'?result.error:'Room unavailable.');e.status=r.status;throw e}
   return result
  }finally{clearTimeout(timeout)}
 }
 function buttons(disabled){$('create').disabled=disabled;$('joinForm').querySelector('button').disabled=disabled}
 function clearInput(){keys.clear();dodge=false;pointer=null;joy={x:0,y:0};$('knob').style.transform='translate(0px,0px)'}
 async function open(action,code){
  buttons(true);lobby('Checking the invitation service…');
  try{
   const r=await request(action==='create'?{action}:{action,room:code});
   room=r.room;token=r.token;state=r.state;seq=0;errors=0;active=true;previous=null;received=performance.now();
   $('lobby').hidden=true;$('match').hidden=false;$('inviteBox').hidden=action!=='create';$('invite').value=action==='create'?room:'';
   canvas.focus({preventScroll:true});update();schedule()
  }catch(e){lobby(e.message||'Invitation service unavailable.')}
  finally{buttons(false)}
 }
 $('create').addEventListener('click',()=>open('create'));
 $('joinForm').addEventListener('submit',e=>{e.preventDefault();const code=$('joinCode').value.trim();if(!/^[A-Za-z0-9_-]{24}$/.test(code)){lobby('Enter the full invitation code.');return}open('join',code)});
 $('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('invite').value);status('Invitation code copied.')}catch{$('invite').select();status('Select and copy the invitation code manually.')}});
 function movement(){const x=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0),y=(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0);let dx=x||joy.x,dy=y||joy.y,mag=Math.max(1,Math.hypot(dx,dy));return {x:dx/mag,y:dy/mag}}
 function schedule(){clearTimeout(loopId);if(active)loopId=setTimeout(poll,250)}
 async function poll(){
  if(!active||busy)return;busy=true;const currentToken=token;
  try{
   const d=dodge;dodge=false;const r=await request({action:'poll',room,seq:seq++, ...movement(),dodge:d},token);
   if(!active||token!==currentToken)return;
   previous=state;state=r.state;received=performance.now();errors=0;update();
   if(state.phase==='finished'||state.phase==='disconnected'){active=false;token='';room='';clearInput()}
  }catch(e){if(!active||token!==currentToken)return;errors++;if(e.status===404||errors>=3){active=false;token='';room='';clearInput();$('dash').disabled=true;status('Connection ended. Start a new invitation room.')}else status('Connection interrupted; retrying…')}
  finally{busy=false;schedule()}
 }
 function update(){
  if(!state)return;const p=state.players[state.me],r=state.players[1-state.me];
  $('timer').textContent=String(Math.ceil(state.time));$('score').textContent=String(p.score);$('aura').textContent=String(p.aura);$('rival').textContent=r?String(r.score):'—';
  $('dash').disabled=state.phase!=='playing'||p.cooldown>.05;$('dash').textContent=p.cooldown>.05?'DODGE · '+p.cooldown.toFixed(1)+'s':'DODGE · READY';
  if(state.phase==='waiting')status('Waiting for your friend to join. Share only this room code.');
  else if(state.phase==='playing'){$('inviteBox').hidden=true;status('Live 2-player match. You are '+(state.me===0?'gold':'violet')+'.')}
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
 function paint(t){
  if(!$('match').hidden&&state){
   const g=ctx.createRadialGradient(W/2,H/2,30,W/2,H/2,570);g.addColorStop(0,'#251738');g.addColorStop(1,'#080617');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
   ctx.strokeStyle='#694f882c';ctx.lineWidth=1;ctx.beginPath();for(let x=0;x<W;x+=48){ctx.moveTo(x,0);ctx.lineTo(x,H)}for(let y=0;y<H;y+=48){ctx.moveTo(0,y);ctx.lineTo(W,y)}ctx.stroke();ctx.strokeStyle='#bda0df66';ctx.lineWidth=3;ctx.strokeRect(10,10,W-20,H-20);
   for(const o of state.orbs){ctx.fillStyle=o.value===3?'#f7d58d':'#b2fae6';const r=o.value===3?8:5;ctx.beginPath();ctx.moveTo(o.x,o.y-r);ctx.lineTo(o.x+r*.6,o.y);ctx.lineTo(o.x,o.y+r);ctx.lineTo(o.x-r*.6,o.y);ctx.closePath();ctx.fill()}
   const alpha=Math.min(1,(t-received)/250);
   for(let i=0;i<state.players.length;i++){
    const p=state.players[i],old=previous?.players[i]||p,x=old.x+(p.x-old.x)*alpha,y=old.y+(p.y-old.y)*alpha,r=13+Math.min(52,Math.sqrt(p.aura)*3.5),c=i===0?'#f6d780':'#b9a0fa';
    const halo=ctx.createRadialGradient(x,y,r*.2,x,y,r*1.5);halo.addColorStop(0,c+'80');halo.addColorStop(1,c+'00');ctx.fillStyle=halo;ctx.beginPath();ctx.arc(x,y,r*1.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle=c;ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();if(p.shield){ctx.strokeStyle='#fff';ctx.setLineDash([5,6]);ctx.beginPath();ctx.arc(x,y,r+5,0,Math.PI*2);ctx.stroke();ctx.setLineDash([])}
    ctx.fillStyle=c;ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillText((i===state.me?'YOU':'RIVAL')+' · '+p.aura,x,y-r-13)
   }
  }
  requestAnimationFrame(paint)
 }
 requestAnimationFrame(paint);
})();
