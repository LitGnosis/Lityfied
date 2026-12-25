import {offerCloudSync,clearCloudSync} from './cloud-sync-ui.mjs';
import {offerStudioMetadata,clearStudioMetadata} from './studio-metadata-ui.mjs';
const $=id=>document.getElementById(id),api='/adult/api/account/';
const labels={inquiry_received:'Inquiry received',proposal_ready:'Proposal ready',proposal_approved:'Proposal approved',in_production:'In production',delivery_ready:'Delivery ready',delivery_accepted:'Delivery accepted'};
const ownerMoves={inquiry_received:'proposal_ready',proposal_approved:'in_production',in_production:'delivery_ready'},clientMoves={proposal_ready:'proposal_approved',delivery_ready:'delivery_accepted'};
let current=null;
function status(message){$('message').textContent=message;}
async function request(action,body){
 const r=await fetch(api+action,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {ok:r.ok,code:r.status,data:await r.json()};
}
function clear(){clearCloudSync();clearStudioMetadata();current=null;$('workspace').hidden=true;$('owner').hidden=true;$('deals').hidden=true;$('deal-list').replaceChildren();$('clients').replaceChildren();}
async function update(){
 const check=await request('me');
 if(!check.ok){clear();$('access').hidden=false;return false;}
 current=check.data;void offerCloudSync();offerStudioMetadata(current.studioDraftsAvailable===true);$('access').hidden=true;$('workspace').hidden=false;$('role').textContent=current.role==='owner'?'Owner workspace':current.role==='client'?'Client workspace':'Adult player account';
 $('role-description').textContent=current.role==='player'?'Your adult player account has no client projects assigned. Available private account tools are shown below.':'View only projects granted to your account. Updates are operational; no legal or payment effect.';
 $('owner').hidden=current.role!=='owner';$('deals').hidden=current.role==='player';
 if(current.role==='owner'){
  const clients=await request('clients');$('clients').replaceChildren(...(clients.data.clients||[]).map(c=>{const o=document.createElement('option');o.value=c.id;o.textContent=c.email;return o;}));
 }
 if(current.role==='player')return true;
 const r=await request('deals');if(!r.ok){status('Project list unavailable. Please sign in again.');return false;}
 $('deal-list').replaceChildren(...(r.data.deals||[]).map(d=>{
  const box=document.createElement('article');box.className='project';const title=document.createElement('strong');title.textContent=d.title;
  const stage=document.createElement('p');stage.textContent=labels[d.state]||'Unknown stage';box.append(title,stage);
  const next=(current.role==='owner'?ownerMoves:clientMoves)[d.state];
  if(next){const b=document.createElement('button');b.type='button';b.textContent='Mark '+labels[next].toLowerCase();b.onclick=async()=>{b.disabled=true;try{const result=await request('advance',{id:d.id,expected:d.state,target:next});status(result.ok?'Operational stage recorded.':'Could not update. Refresh and try again.');await update();}catch{status('Connection unavailable.');}finally{b.disabled=false;}};box.append(b);}
  return box;
 }));
 if(!r.data.deals?.length){const p=document.createElement('p');p.textContent='No assigned projects.';$('deal-list').append(p);}
 return true;
}
function bind(id,action,transform,onSuccess){$(id).addEventListener('submit',async event=>{event.preventDefault();const form=event.target,button=form.querySelector('button');button.disabled=true;
 try{const data=transform(new FormData(form)),r=await request(action,data);if(!r.ok){status(r.code===429?'Too many attempts. Try later.':'Unable to complete this request. Check your details or invitation.');return;}form.reset();await onSuccess(r);}
 catch{status('Hosted account connection unavailable.');}finally{button.disabled=false;}});}
bind('login','login',f=>({email:f.get('email'),password:f.get('password'),otp:f.get('otp')}),async()=>{if(await update())status('Signed in.');else status('Session could not be verified. Check browser cookies or try again.');});
bind('activate','activate',f=>({email:f.get('email'),invite:f.get('invite'),password:f.get('password'),adult:f.get('adult')==='on'}),async()=>{status('Account activated. Sign in using your new password.');});
bind('assign','open-deal',f=>({client:f.get('client'),title:f.get('title')}),async()=>{status('Private project opened.');await update();});
$('logout').onclick=async()=>{clearCloudSync();clearStudioMetadata();try{const r=await request('logout',{});if(r.ok){clear();$('access').hidden=false;status('Signed out.');}else status('Sign-out failed. Retry; do not leave this device unattended.');}catch{status('Sign-out unavailable. Retry when connected.');}};
(async()=>{try{const r=await request('status');if(!r.ok||r.data.enabled!==true){$('availability').textContent='Hosted adult accounts are not enabled. No credentials can be submitted.';return;}$('availability').textContent='Private invited adults only. Sessions expire and can be revoked.';await update();}catch{$('availability').textContent='Hosted account service unavailable.';}})();

window.addEventListener('pagehide',()=>{clear();});window.addEventListener('pageshow',event=>{if(event.persisted)void update().catch(()=>clear());});
