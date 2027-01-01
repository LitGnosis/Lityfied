import {buildCreatorIntroduction} from './independent-creators-core.mjs';
const by=id=>document.getElementById(id);
const form=by('creator-intro-form'),status=by('creator-status'),result=by('creator-result'),draft=by('creator-draft'),mail=by('creator-mail');
let reviewed=null;
function reset(){reviewed=null;result.hidden=true;draft.value='';mail.removeAttribute('href');status.textContent='';}
form.hidden=false;form.addEventListener('input',reset);
for(const a of document.querySelectorAll('[data-lane]'))a.addEventListener('click',()=>{by('creator-lane').value=a.dataset.lane;reset();});
by('creator-clear').addEventListener('click',()=>{form.reset();reset();by('creator-name').focus();});
form.addEventListener('submit',event=>{event.preventDefault();reset();const values={};for(const name of ['name','project','lane','region','stage','portfolio','summary'])values[name]=by('creator-'+name).value;values.confirm=by('creator-confirm').checked;
 reviewed=buildCreatorIntroduction(values);if(!reviewed){status.textContent='Please use valid public project information and a public HTTPS portfolio link without private tokens or tracking parameters.';return;}
 draft.value=reviewed.body;mail.href=reviewed.href;result.hidden=false;status.textContent='Draft ready. Nothing has been sent. Review the message and send it from your own email account.';draft.focus();
});
by('creator-download').addEventListener('click',()=>{if(!reviewed)return;const url=URL.createObjectURL(new Blob([reviewed.body+'\n'],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='lityfied-creator-introduction.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
