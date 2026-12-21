import {usd} from './pricing.mjs';
const $=q=>document.querySelector(q);
let stage;
function clear(){
 $('#pay').hidden=$('section').hidden=true;
 $('output').textContent='';
}
$('input').oninput=clear;
async function run(action){
 const key=$('input').value;
 clear();
 try{
  const res=await fetch('/api/studio-pilot/'+(action==='pay'?'checkout':'workspace'),{
    method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({action,stage,note:action==='revise'?$('textarea').value:undefined})
  });
  if(key!==$('input').value)return;
  if(!res.ok)throw Error();
  const data=await res.json();
  if(key!==$('input').value)return;
  if(action==='pay'){
   if(new URL(data.url).origin!=='https://checkout.stripe.com')throw Error();
   location.assign(data.url);
   return;
  }
  if(action==='revise'){$('textarea').value='';return run('view')}
  stage=data.stage;
  const q=data.quote;
  $('output').textContent=[q.name,q.scope,q.recurring?'Monthly test subscription':'One-time test payment',
    'Before tax '+usd(q.now)+' · later '+usd(q.balance),'Stage • '+stage,
    data.paid===null?'Payment unconfirmed':'Test payment verified',data.requested?'Revision pending':''].join('\n');
  $('#pay').hidden=data.paid!==null;
  $('section').hidden=data.paid===null||data.requested||stage==='delivered';
 }catch{$('output').textContent='Sandbox unavailable or request declined. Check access and refresh.'}
}
$('form').onsubmit=e=>{e.preventDefault();run('view')};
$('#pay').onclick=()=>run('pay');
$('#revise').onclick=()=>run('revise');
