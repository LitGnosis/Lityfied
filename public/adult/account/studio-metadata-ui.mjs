/* Optional invite-only metadata. No media, local storage or automatic API calls. */
const $=id=>document.getElementById('studio-metadata'+(id?'-'+id:''));
const panel=$(''),body=$('body'),tools=$('tools'),consent=$('consent'),form=$('form');
const formats=new Set(['film','animation','audio','game','written','other']);
const uuid=/^[0-9a-f-]{36}$/i;
let epoch=0,state=null,selected=null,busy=false,active=null;
function status(t){$('status').textContent=t;}
function resetForm(){selected=null;form.reset();form.hidden=true;$('edit-heading').textContent='New private draft';}
function resetBody(){state=null;resetForm();body.hidden=true;tools.hidden=true;consent.hidden=true;$('retry').hidden=true;$('open').hidden=false;$('list').replaceChildren();$('opt-in').checked=false;$('erase-confirm').checked=false;status('');}
function invalidate(){epoch++;active?.abort();active=null;busy=false;}
export function clearStudioMetadata(){invalidate();panel.hidden=true;resetBody();}
export function offerStudioMetadata(advertised){clearStudioMetadata();panel.hidden=advertised!==true;} // called only after successful existing /me; no fetch.
function setBusy(v){busy=v;for(const x of body.querySelectorAll('button,input,textarea,select'))x.disabled=v;
 $('close').disabled=false;$('enable').disabled=v||!$('opt-in').checked;$('erase').disabled=v||!$('erase-confirm').checked;}
const safeGen=g=>Number.isSafeInteger(g)&&g>=0;
function validDraft(d){return d&&uuid.test(d.id)&&uuid.test(d.request_id)&&Number.isInteger(d.revision)&&d.revision>0&&(d.template_id===null||uuid.test(d.template_id))&&typeof d.title==='string'&&d.title.length<=240&&formats.has(d.format)&&typeof d.concept==='string'&&d.concept.length<=4000;}
function validState(v){return v?.status==='ok'&&safeGen(v.generation)&&typeof v.enabled==='boolean'&&Array.isArray(v.drafts)&&v.drafts.length<=30&&v.drafts.every(validDraft)&& (v.enabled||v.drafts.length===0);}
async function request(action,data){
 const ctl=new AbortController();active=ctl;const timer=setTimeout(()=>ctl.abort(),10000);
 try{
  const r=await fetch('/adult/api/studio/'+action,{method:data===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',signal:ctl.signal,headers:data===undefined?{}:{'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})});
  return {ok:r.ok,code:r.status,data:await r.json()};
 }finally{clearTimeout(timer);if(active===ctl)active=null;}
}
function render(){
 if(!state)return;
 consent.hidden=state.enabled;tools.hidden=!state.enabled;$('retry').hidden=true;$('list').replaceChildren();
 if(!state.enabled){resetForm();$('opt-in').checked=false;$('erase-confirm').checked=false;return;}
 if(!state.drafts.length){const li=document.createElement('li');li.textContent='No saved private drafts.';$('list').append(li);}
 for(const d of state.drafts){const li=document.createElement('li'),title=document.createElement('span');title.textContent=d.title+' · '+d.format+' · revision '+d.revision;li.append(title);
  if(d.template_id===null){const b=document.createElement('button');b.type='button';b.textContent='Edit';b.setAttribute('aria-label','Edit '+d.title);b.onclick=()=>edit(d);li.append(b);}else{const n=document.createElement('small');n.textContent='Template draft is unavailable in this metadata-only workspace.';li.append(n);}
  $('list').append(li);}
 $('new').disabled=state.drafts.length>=30;
}
function edit(d=null){
 if(busy||!state?.enabled||d?.template_id)return;
 resetForm();selected=d;
 $('edit-heading').textContent=d?'Edit private draft':'New private draft';
 $('title').value=d?.title??'';$('format').value=d?.format??'animation';$('concept').value=d?.concept??'';
 form.hidden=false;$('title').focus();
}
function unavailable(message){state=null;resetForm();consent.hidden=true;tools.hidden=true;$('list').replaceChildren();$('opt-in').checked=false;$('erase-confirm').checked=false;$('retry').hidden=false;status(message);}
async function load(){
 if(busy)return;const token=epoch;setBusy(true);
 try{
  // The existing authenticated drafts endpoint itself verifies provider readiness.
  // No redundant public status query or unauthenticated probe.
  const r=await request('drafts');if(token!==epoch)return;
  if(r.code===503){unavailable('Hosted private planning drafts are unavailable. Your device-local Studio remains available.');return;}
  if(!r.ok||!validState(r.data)){unavailable('Private drafts could not be loaded. No changes were made.');return;}
  state=r.data;resetForm();render();status(state.enabled?'Your private planning drafts loaded.':'Private planning storage is off.');
 }catch{if(token===epoch)unavailable('Private drafts could not be verified. No changes were made.');}
 finally{if(token===epoch){setBusy(false);if(state?.enabled&&state.drafts.length>=30)$('new').disabled=true;}}
}
async function write(action,data,onSuccess){
 if(busy||!state)return;
 const token=epoch;setBusy(true);
 try{
  const r=await request(action,data);if(token!==epoch)return;
  if(!r.ok){unavailable(r.code===409?'Your account changed or a save conflicted. Refresh before editing.':r.code===400?'The server rejected the draft or its content. Refresh before saving again.':'No change was confirmed. Refresh before editing.');return;}
  onSuccess(r.data);
 }catch{if(token===epoch)unavailable('Connection interrupted; no change is confirmed. Refresh to see your saved state before retrying.');}
 finally{if(token===epoch){setBusy(false);if(state?.enabled&&state.drafts.length>=30)$('new').disabled=true;}}
}
$('open').onclick=()=>{invalidate();resetBody();$('open').hidden=true;body.hidden=false;status('Checking availability…');void load();};
$('retry').onclick=()=>void load();
$('close').onclick=()=>{invalidate();resetBody();$('open').focus();};
$('refresh').onclick=()=>void load();
$('opt-in').onchange=()=>{$('enable').disabled=busy||!$('opt-in').checked;};
$('erase-confirm').onchange=()=>{$('erase').disabled=busy||!$('erase-confirm').checked;};
$('enable').onclick=()=>{if(state&&!state.enabled&&$('opt-in').checked)void write('consent',{generation:state.generation,enable:true},v=>{
 if(v?.status!=='enabled'||v.generation!==state.generation){unavailable('No consent change was confirmed. Refresh.');return;}
 state={...state,enabled:true};render();status('Private planning storage enabled.');
});};
$('erase').onclick=()=>{if(state?.enabled&&$('erase-confirm').checked)void write('consent',{generation:state.generation,enable:false},v=>{
 if(v?.status!=='cleared'||v.generation!==state.generation+1){unavailable('No erase was confirmed. Refresh.');return;}
 state={status:'ok',enabled:false,generation:v.generation,drafts:[]};render();status('Your hosted Studio drafts were erased and private planning storage turned off.');
});};
$('new').onclick=()=>edit();$('cancel').onclick=resetForm;
form.onsubmit=e=>{
 e.preventDefault();if(busy||!state?.enabled||!form.reportValidity())return;
 const title=$('title').value.trim(),concept=$('concept').value.trim(),format=$('format').value;
 if(!title||!concept||!formats.has(format)||title.length>120||concept.length>2000)return;
 let requestId;try{requestId=selected?.request_id??crypto.randomUUID();}catch{status('Secure browser unavailable. Nothing saved.');return;}
 const draft=selected,revision=draft?.revision??0;
 const payload={generation:state.generation,draft:draft?.id??null,revision,request:requestId,template:null,title,format,concept};
 void write('save-draft',payload,v=>{
  if(!['saved','duplicate'].includes(v?.status)||!uuid.test(v.id)||!Number.isInteger(v.revision)||v.revision!==revision+1||(draft&&v.id!==draft.id)){unavailable('No save was confirmed. Refresh.');return;}
  const row={id:v.id,request_id:requestId,template_id:null,title,format,concept,revision:v.revision};
  state={...state,drafts:[row,...state.drafts.filter(x=>x.id!==row.id)]};resetForm();render();status('Private draft saved.');
 });
};
