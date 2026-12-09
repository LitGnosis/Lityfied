'use strict';
const $=s=>document.querySelector(s);
let enabled=false,membershipOpen=false,loginOpen=false,busy=false;
async function api(path,body){
 const r=await fetch('/v1/clip/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();if(!r.ok){const e=Error(typeof data.detail==='string'?data.detail:'Request failed');e.status=r.status;throw e}return data;
}
function show(t){$('#status').textContent=t}
async function action(fn){if(busy)return;busy=true;try{await fn()}catch(e){show(e.message)}finally{busy=false}}
async function load(){
 try{
  const a=await api('account');$('#login').hidden=true;$('#account').hidden=false;$('#balance').textContent=a.credits+' clip credits';
  $('#buy').disabled=!enabled||a.billing_hold||a.credits>=10;$('#generate').disabled=!enabled||a.billing_hold||a.credits<1;
  if(a.pending_order)sessionStorage.setItem('clip-order',a.pending_order);else sessionStorage.removeItem('clip-order');
  const list=$('#clips');list.replaceChildren();
  for(const clip of a.clips){const item=document.createElement('li');item.textContent=clip.title+' — '+clip.state;if(clip.state==='complete'){const link=document.createElement('button');link.textContent='Download MP4';link.onclick=()=>action(async()=>{const r=await api(clip.id+'/download');const u=new URL(r.url);if(u.protocol!=='https:')throw Error('Invalid download link');location.assign(u.href)});item.append(link)}list.append(item)}
 }catch(e){if(e.status===401){$('#account').hidden=true;$('#login').hidden=!loginOpen}else throw e}
}
$('#emailForm').onsubmit=e=>{e.preventDefault();action(async()=>{await api('code',{email:$('#email').value});$('#codeForm').hidden=false;show('Check your email for the sign-in code.')})};
$('#codeForm').onsubmit=e=>{e.preventDefault();action(async()=>{await api('signin',{email:$('#email').value,code:$('#code').value});$('#code').value='';await load();show('Signed in.')})};
$('#buy').onclick=()=>action(async()=>{let id=sessionStorage.getItem('clip-order')||crypto.randomUUID();sessionStorage.setItem('clip-order',id);const r=await api('checkout',{request_id:id});const u=new URL(r.url);if(u.protocol!=='https:'||u.hostname!=='checkout.stripe.com')throw Error('Invalid Checkout URL');location.assign(u.href)});
$('#shotForm').onsubmit=e=>{e.preventDefault();action(async()=>{const title=$('#title').value,shot=$('#shot').value,visual_style=$('#visualStyle').value;let prev;try{prev=JSON.parse(sessionStorage.getItem('clip-render')||'null')}catch{}const id=prev&&prev.title===title&&prev.shot===shot&&prev.visual_style===visual_style?prev.id:crypto.randomUUID();sessionStorage.setItem('clip-render',JSON.stringify({title,shot,visual_style,id}));const r=await api('generate',{request_id:id,title,shot,visual_style,rights:$('#shotRights').checked});sessionStorage.removeItem('clip-render');show('Clip queued: '+r.id);await load()})};
$('#refresh').onclick=()=>action(load);$('#logout').onclick=()=>action(async()=>{await api('signout',{});sessionStorage.removeItem('clip-order');sessionStorage.removeItem('clip-render');await load()});
action(async()=>{const r=await api('availability');enabled=r.available;membershipOpen=!!r.membership_open;loginOpen=!!r.login_open;$('#availability').textContent=enabled?'Five seconds of AI video with native audio. $1 per clip. Daily limits apply.':'Video generation is currently disabled by the production service.';await load()});
