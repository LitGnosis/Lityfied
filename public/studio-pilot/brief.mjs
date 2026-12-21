import {offers,monthly,quote,usd,agencyCredit} from './pricing.mjs';
const $=s=>document.querySelector(s);
const form=$('form'), steps=[...form.querySelectorAll('fieldset')];
const {plan,terms}=form.elements;
let step=0;
for(const [id,[cost,name,scope]] of Object.entries(offers)){
  const label=name+' · '+usd(cost)+(monthly(id)?'/mo':'');
  plan.querySelectorAll('optgroup')[Number(monthly(id))].append(new Option(label,id));
  $('#example').add(new Option(label,id));
  if(monthly(id)){
    const btn=document.createElement('button');
    btn.type='button';
    btn.textContent=label+' — '+scope;
    btn.onclick=()=>{plan.value=id;setPlan();show(0)};
    $('#plans').append(btn);
  }
}
function setPlan(){
  $('#scope').textContent=offers[plan.value][2];
  terms.replaceChildren(...(monthly(plan.value)?[new Option('Monthly proposal','monthly')]:
    [new Option('50% deposit','deposit'),new Option('Full payment · 5% proposed discount','full')]));
}
function review(){
  const q=quote(plan.value,terms.value);
  const val=k=>form.elements.namedItem(k).value.trim();
  const body=['Please review this proposed scope.',val('brand'),val('market'),val('goal'),q.name,q.scope,val('look'),val('language'),val('script'),
    'Agency reference • '+(val('agency')||'None'),terms.selectedOptions[0].textContent,
    (q.recurring?'Monthly estimate ':'Initial estimate ')+usd(q.now)+(q.balance?' + '+usd(q.balance)+' at approval':'')+' before tax.'].join('\n');
  $('#summary').textContent=body;
  $('#email').href='mailto:litgnosisllc@gmail.com?subject='+encodeURIComponent('Studio request — '+q.name)+'&body='+encodeURIComponent(body);
  $('#status').textContent='';
}
function show(n){
  step=n;
  steps.forEach((item,i)=>{item.disabled=item.hidden=i!==n});
  $('#back').hidden=n===0;
  $('#next').hidden=n===3;
  if(n===3)review();
  steps[n].querySelector('input,select').focus();
}
plan.onchange=setPlan;
terms.onchange=review;
$('#back').onclick=()=>show(Math.max(0,step-1));
form.onsubmit=e=>{e.preventDefault();if(step<3){const empty=[...steps[step].querySelectorAll('[required]')].find(x=>!x.value.trim());if(empty){empty.value='';empty.reportValidity();return}show(step+1)}};
$('#copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('#summary').textContent);$('#status').textContent='Copied. Paste into your email.'}
  catch{window.getSelection().selectAllChildren($('#summary'));$('#status').textContent='Use Copy on the selected request.'}
};
function credit(){
 const amount=offers[$('#example').value][0];
 $('#credit').textContent=usd(agencyCredit(amount))+' per fully collected list-price payment before adjustments.';
}
$('#example').onchange=credit;
plan.value='anime';
setPlan();credit();
