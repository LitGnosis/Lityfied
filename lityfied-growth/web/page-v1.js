'use strict';
const form=document.querySelector('#contact');
let requestId=crypto.randomUUID();
form?.addEventListener('submit',async event=>{
  event.preventDefault(); const btn=form.querySelector('button[type=submit]'); const result=document.querySelector('#result');
  const f=new FormData(form); btn.disabled=true; result.textContent='Sending…';
  const body={request_id:requestId,name:f.get('name'),email:f.get('email'),phone:f.get('phone'),message:f.get('message'),website:f.get('website'),email_opt_in:f.has('email_opt_in'),sms_opt_in:f.has('sms_opt_in')};
  try {const response=await fetch(form.dataset.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('Failed'); result.textContent='Thanks! Your inquiry was received.'; form.reset(); requestId=crypto.randomUUID();
  } catch {result.textContent='Unable to submit. Check the details and try again. Use international phone format if provided.';} finally {btn.disabled=false;}
});
document.querySelectorAll('[data-video]').forEach(btn=>btn.addEventListener('click',()=>{
  const v=document.createElement('video');v.controls=true;v.preload='none';v.playsInline=true;v.src=btn.dataset.video;v.setAttribute('aria-label','Promotional video');btn.replaceWith(v);v.play().catch(()=>{});
}));
