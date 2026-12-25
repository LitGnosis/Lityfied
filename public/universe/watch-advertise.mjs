import {SPONSOR_TIERS,buildSponsorBrief} from './watch-advertise-core.mjs';
import './watch-house-offers.mjs';
const get=id=>document.getElementById(id);
const form=get('sponsor-inquiry-fields'),feedback=get('sponsor-feedback'),draft=get('sponsor-draft'),open=get('sponsor-email'),download=get('sponsor-download');
if(form&&feedback&&draft&&open&&download){
 let prepared=null;
 const fields=['sponsor-tier','sponsor-organization','sponsor-placement','sponsor-audience','sponsor-dates','sponsor-budget','sponsor-creative'];
 const clearPrepared=()=>{prepared=null;draft.value='';open.hidden=true;open.removeAttribute('href');download.disabled=true;};
 const invalidate=()=>{clearPrepared();feedback.textContent='Draft changed. Review it before opening email or downloading.';};
 for(const id of fields)get(id).addEventListener('input',invalidate);
 get('sponsor-acknowledge').addEventListener('change',invalidate);
 for(const link of document.querySelectorAll('[data-sponsor-tier]'))link.addEventListener('click',()=>{
  get('sponsor-tier').value=link.dataset.sponsorTier;invalidate();
  setTimeout(()=>get('sponsor-organization').focus(),0);
 });
 get('sponsor-review').addEventListener('click',()=>{
  clearPrepared();
  try{
   prepared=buildSponsorBrief({tier:get('sponsor-tier').value,organization:get('sponsor-organization').value,placement:get('sponsor-placement').value,audience:get('sponsor-audience').value,dates:get('sponsor-dates').value,budget:get('sponsor-budget').value,creative:get('sponsor-creative').value,acknowledged:get('sponsor-acknowledge').checked});
   draft.value='Subject: '+prepared.subject+'\n\n'+prepared.body;
   download.disabled=false;
   // Many mail clients truncate long URLs. Offer the full local brief instead.
   if(prepared.mailto.length<=1800){open.href=prepared.mailto;open.hidden=false;feedback.textContent='Draft ready. Open it in your own email application or download it. Nothing has been sent, charged or reserved.';}
   else feedback.textContent='Draft ready. It is too long for a reliable email link; download it or copy its text into your email. Nothing sent or reserved.';
  }catch(e){feedback.textContent=e.message+' Nothing sent.';}
 });
 download.addEventListener('click',()=>{
  if(!prepared)return;
  const url=URL.createObjectURL(new Blob([draft.value+'\n'],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='lityfied-tv-sponsor-inquiry.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  feedback.textContent='Draft downloaded. You decide whether and when to send it. No reservation or payment.';
 });
 get('sponsor-clear').addEventListener('click',()=>{
  for(const id of fields.slice(1))if(id!=='sponsor-placement')get(id).value='';
  get('sponsor-tier').selectedIndex=0;get('sponsor-placement').selectedIndex=0;get('sponsor-acknowledge').checked=false;
  clearPrepared();feedback.textContent='Local draft cleared. Previously downloaded files remain on your device.';get('sponsor-organization').focus();
 });
 // A shared first-party rate-card link may preselect one exact tier only.
 const requested=new URLSearchParams(location.search).getAll('tier');
 if(requested.length===1&&SPONSOR_TIERS.some(tier=>tier.id===requested[0]))get('sponsor-tier').value=requested[0];
 form.hidden=false;
}
