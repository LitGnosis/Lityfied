'use strict';
const region=document.querySelector('#region'), track=document.querySelector('#track'), brief=document.querySelector('#brief'), mail=document.querySelector('#mail'), copy=document.querySelector('#copy'), status=document.querySelector('#status');
const cards=[...document.querySelectorAll('[data-region]')];
const selected=el=>el.selectedOptions[0].textContent;
function update(){
 cards.forEach(card=>card.hidden=region.value!=='all' && card.dataset.region!==region.value);
 const subject='Lit Gnosis | '+selected(track);
 const fields=JSON.parse(brief.dataset.fields);
 const body=[subject,'',...(region.value==='all'?[]:[selected(region),'']),...fields.map(f=>f+': '),'','https://litgnosis.com','https://lityfied.com'].join('\n');
 brief.value=body;
 mail.href='mailto:LitGnosisLLC@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
 status.textContent='';
}
region.addEventListener('change',update);track.addEventListener('change',update);
copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(brief.value);status.textContent=copy.dataset.success;}catch{brief.focus();brief.select();status.textContent=copy.dataset.fallback;}});
copy.hidden=false; update();
