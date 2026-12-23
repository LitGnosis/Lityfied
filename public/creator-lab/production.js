(() => {
'use strict';
const core=window.LityfiedProduction, $=id=>document.getElementById(id);
const storageKey='lityfied.production-workspace.explicit.v1', maxBytes=2*1024*1024;
let plan=core.fresh(), sceneId='', shotId='';
const dirty=new Set();
const forms=['project-form','scene-form','shot-form','qa-form'];
const text=(id,value)=>{$(id).textContent=value;};
const value=(id,v)=>{$(id).value=v;};
const read=id=>$(id).value;
const int=id=>Number(read(id)||0);
const status=m=>text('status',m);
const clone=doc=>JSON.parse(JSON.stringify(doc));
const node=(tag,content,attrs={})=>{const el=document.createElement(tag);if(content!==undefined)el.textContent=content;for(const [key,v] of Object.entries(attrs))el.setAttribute(key,v);return el;};
const options=(el,values)=>el.replaceChildren(...values.map(v=>node('option',v,{value:v})));
const scene=()=>plan.scenes.find(s=>s.id===sceneId);
const shot=()=>scene()?.shots.find(s=>s.id===shotId);
const localDay=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const time=n=>n>=60?Math.floor(n/60)+'m '+(n%60)+'s':n+'s';
function act(fn){try{fn();}catch(e){status(e.message||'Could not complete that local action.');}}
function clean(except){
 if([...dirty].some(id=>id!==except)){status('Save the other edited form(s) before changing or exporting this plan.');return false;}
 return true;
}
function commit(fn,except){
 if(!except&&!clean())return false;
 const draft=clone(plan);fn(draft);plan=core.normalize(draft);
 if(except)dirty.delete(except);
 return true;
}
function mark(form){if(!dirty.has(form)){dirty.add(form);status('Unsaved form changes: click that section’s Save button to update the in-memory plan.');}}
for(const id of forms){$(id).addEventListener('input',()=>mark(id));$(id).addEventListener('change',()=>mark(id));}
options($('project-kind'),core.kinds);options($('project-phase'),core.phases);options($('scene-phase'),core.phases);options($('scene-status'),core.states);options($('shot-status'),core.states);
function overview(){
 const m=core.metrics(plan);
 text('count-scenes',m.scenes);text('count-shots',m.shots);text('time-scenes',time(m.sceneSeconds));text('time-shots',time(m.shotSeconds));text('reviewed-shots',m.reviewed+' / '+m.shots);text('passed-qa',m.qaPassed+' / '+m.qaTotal);
 const target=plan.project.targetSeconds;
 text('runtime-note',target?'Target '+time(target)+' · '+(m.sceneSeconds===target?'scene timing matches target.':m.sceneSeconds<target?'scene timing is '+time(target-m.sceneSeconds)+' under target.':'scene timing is '+time(m.sceneSeconds-target)+' over target.'):'No target runtime set. Scene and shot timing are independent estimates.');
 const rows=core.schedule(plan);
 $('schedule-rows').replaceChildren(...(rows.length?rows.map(r=>{
  const tr=node('tr'),when=r.date<localDay()&&r.status!=='Reviewed locally'?r.date+' · past target':r.date;
  tr.append(node('td',when),node('td',r.kind+' — '+r.title),node('td',r.status));return tr;
 }):[node('tr')]));
 if(!rows.length)$('schedule-rows').firstChild.append(node('td','No dates recorded yet.',{colspan:'3'}));
 text('revision',plan.revision);
 $('history').replaceChildren(...plan.history.map(r=>node('li','Revision '+r.revision+' · '+r.date+' — '+r.note)));
}
function projectFields(){
 const p=plan.project;
 for(const [id,key] of [['project-title','title'],['project-kind','kind'],['project-phase','phase'],['project-logline','logline'],['project-audience','audience'],['project-language','language'],['project-format','format'],['project-target','targetSeconds'],['project-start','startDate'],['project-deadline','deadline']])value(id,p[key]);
}
function renderBoard(){
 if(!scene())sceneId=plan.scenes[0]?.id||'';
 $('scene-select').replaceChildren(...plan.scenes.map((s,i)=>node('option',(i+1)+'. '+s.title+' · '+s.status,{value:s.id})));
 value('scene-select',sceneId);
 const current=scene(),si=plan.scenes.findIndex(s=>s.id===sceneId);
 $('scene-form').hidden=!current;$('shot-panel').hidden=!current;
 $('scene-up').disabled=si<=0;$('scene-down').disabled=si<0||si===plan.scenes.length-1;$('remove-scene').disabled=!current;
 $('add-scene').disabled=plan.scenes.length>=100;
 if(!current){shotId='';return;}
 for(const [id,key] of [['scene-title','title'],['scene-phase','phase'],['scene-status','status'],['scene-seconds','seconds'],['scene-due','due'],['scene-notes','notes']])value(id,current[key]);
 if(!shot())shotId=current.shots[0]?.id||'';
 $('shot-select').replaceChildren(...current.shots.map((s,i)=>node('option',(i+1)+'. '+s.title+' · '+s.status,{value:s.id})));value('shot-select',shotId);
 const selected=shot(), ti=current.shots.findIndex(t=>t.id===shotId);
 $('shot-form').hidden=!selected;$('shot-up').disabled=ti<=0;$('shot-down').disabled=ti<0||ti===current.shots.length-1;$('remove-shot').disabled=!selected;$('add-shot').disabled=core.metrics(plan).shots>=800;
 if(selected)for(const [id,key] of [['shot-title','title'],['shot-status','status'],['shot-seconds','seconds'],['shot-due','due'],['shot-notes','notes']])value(id,selected[key]);
}
function qaFields(){
 $('qa-grid').replaceChildren(...core.qaKeys.map(([key,name])=>{
  const q=plan.qa.find(x=>x.key===key),box=node('div',undefined,{class:'qa'}),strong=node('strong',name);
  const a=node('label','Manual review result',{for:'qa-status-'+key}),select=node('select',undefined,{id:'qa-status-'+key});options(select,core.qaStates);select.value=q.status;a.append(select);
  const b=node('label','Evidence / fix note',{for:'qa-note-'+key}),notes=node('textarea',undefined,{id:'qa-note-'+key,maxlength:'500',rows:'2'});notes.value=q.evidence;b.append(notes);
  box.append(strong,a,b);return box;
 }));
}
function all(){projectFields();renderBoard();qaFields();overview();}
$('project-form').addEventListener('submit',e=>{e.preventDefault();act(()=>{
 if(!commit(p=>{p.project={title:read('project-title'),kind:read('project-kind'),phase:read('project-phase'),logline:read('project-logline'),audience:read('project-audience'),language:read('project-language'),format:read('project-format'),targetSeconds:int('project-target'),startDate:read('project-start'),deadline:read('project-deadline')};},'project-form'))return;
 overview();status('Project details saved to this working plan (not browser storage).');
});});
$('scene-form').addEventListener('submit',e=>{e.preventDefault();act(()=>{
 if(!scene()||!commit(p=>{const s=p.scenes.find(x=>x.id===sceneId);Object.assign(s,{title:read('scene-title'),phase:read('scene-phase'),status:read('scene-status'),seconds:int('scene-seconds'),due:read('scene-due'),notes:read('scene-notes')});},'scene-form'))return;
 if(dirty.has('shot-form')){const selected=$('scene-select').selectedOptions[0];if(selected)selected.textContent=(plan.scenes.findIndex(s=>s.id===sceneId)+1)+'. '+scene().title+' · '+scene().status;}else renderBoard();overview();status('Scene edit saved to the working plan.'+(dirty.size?' Other form edits remain unsaved.':''));
});});
$('shot-form').addEventListener('submit',e=>{e.preventDefault();act(()=>{
 if(!shot()||!commit(p=>{const t=p.scenes.find(x=>x.id===sceneId).shots.find(x=>x.id===shotId);Object.assign(t,{title:read('shot-title'),status:read('shot-status'),seconds:int('shot-seconds'),due:read('shot-due'),notes:read('shot-notes')});},'shot-form'))return;
 if(dirty.has('scene-form')){const selected=$('shot-select').selectedOptions[0];if(selected)selected.textContent=(scene().shots.findIndex(t=>t.id===shotId)+1)+'. '+shot().title+' · '+shot().status;}else renderBoard();overview();status('Shot edit saved to the working plan.'+(dirty.size?' Other form edits remain unsaved.':''));
});});
$('scene-select').addEventListener('change',()=>{if(!clean()){value('scene-select',sceneId);return;}sceneId=read('scene-select');shotId='';renderBoard();});
$('shot-select').addEventListener('change',()=>{if(!clean()){value('shot-select',shotId);return;}shotId=read('shot-select');renderBoard();});
$('add-scene').addEventListener('click',()=>act(()=>{const item=core.newScene();if(!commit(p=>p.scenes.push(item)))return;sceneId=item.id;shotId='';renderBoard();overview();$('scene-title').focus();status('New scene added. Edit and save its details.');}));
$('add-shot').addEventListener('click',()=>act(()=>{if(!scene())return;const item=core.newShot();if(!commit(p=>p.scenes.find(x=>x.id===sceneId).shots.push(item)))return;shotId=item.id;renderBoard();overview();$('shot-title').focus();status('New shot added. Edit and save its details.');}));
function move(what,delta){act(()=>{
 if(!commit(p=>{const list=what==='scene'?p.scenes:p.scenes.find(s=>s.id===sceneId).shots;const index=list.findIndex(x=>x.id===(what==='scene'?sceneId:shotId));if(index<0||index+delta<0||index+delta>=list.length)return;list.splice(index+delta,0,list.splice(index,1)[0]);}))return;renderBoard();status('Production order updated.');
});}
$('scene-up').addEventListener('click',()=>move('scene',-1));$('scene-down').addEventListener('click',()=>move('scene',1));$('shot-up').addEventListener('click',()=>move('shot',-1));$('shot-down').addEventListener('click',()=>move('shot',1));
$('remove-scene').addEventListener('click',()=>act(()=>{if(!scene()||!clean()||!confirm('Remove this scene and its planned shot list?'))return;if(!commit(p=>{p.scenes=p.scenes.filter(s=>s.id!==sceneId);}))return;sceneId='';shotId='';renderBoard();overview();status('Scene removed from the working plan.');}));
$('remove-shot').addEventListener('click',()=>act(()=>{if(!shot()||!clean()||!confirm('Remove this planned shot?'))return;if(!commit(p=>{const s=p.scenes.find(x=>x.id===sceneId);s.shots=s.shots.filter(t=>t.id!==shotId);}))return;shotId='';renderBoard();overview();status('Shot removed from the working plan.');}));
$('qa-form').addEventListener('submit',e=>{e.preventDefault();act(()=>{
 if(!commit(p=>{p.qa=core.qaKeys.map(([key])=>({key,status:read('qa-status-'+key),evidence:read('qa-note-'+key)}));},'qa-form'))return;
 overview();status('Manual QA notes saved. No external verification or release is implied.');
});});
$('checkpoint').addEventListener('click',()=>act(()=>{if(!clean())return;plan=core.nextRevision(plan,read('revision-note'),localDay());value('revision-note','');overview();status('Revision '+plan.revision+' created. Download a JSON copy to keep this checkpoint independently.');}));
function bytes(doc){const str=JSON.stringify(core.normalize(doc),null,2);if(new Blob([str]).size>maxBytes)throw Error('Plan exceeds the 2 MiB file limit. Reduce notes or split the plan.');return str;}
$('export').addEventListener('click',()=>act(()=>{if(!clean())return;const data=bytes(plan),blob=new Blob([data],{type:'application/json'}),url=URL.createObjectURL(blob),a=node('a',undefined,{href:url,download:'lityfied-production-r'+plan.revision+'.json'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Production plan JSON download started. No media or personal files were uploaded.');}));
function replace(next,message){
 if(!clean())return;
 if((plan.scenes.length||plan.project.title!=='Untitled project'||plan.revision>1||plan.qa.some(q=>q.status!=='Not reviewed'))&&!confirm('Replace the current working plan? Export first if you need this version.'))return;
 plan=core.normalize(next);sceneId='';shotId='';all();status(message);
}
$('new').addEventListener('click',()=>act(()=>replace(core.fresh(),'Blank working plan created.')));
$('demo').addEventListener('click',()=>act(()=>replace(core.demo(),'Fictional example opened. This is not an existing production or verified client project.')));
$('import-plan').addEventListener('click',async()=>{try{
 if(!clean())return;const file=$('import-file').files[0];if(!file||file.size>maxBytes)throw Error('Choose a JSON file of 2 MiB or less.');
 // File data is read locally; strict normalization strips unknown properties.
 const raw=JSON.parse(await file.text());
 const isScreenplay=raw?.status==='planning-only'&&raw?.schema!==core.schema;
 const next=isScreenplay?core.importScreenplay(raw):core.normalize(raw);
 replace(next,isScreenplay?'Screenplay headings and timing imported as a planning-only board. Source dialogue was not included.':'Versioned production plan imported. No remote file access occurred.');
 }catch(e){status('Import rejected: '+e.message);}});
$('storage-consent').addEventListener('change',()=>{$('local-save').disabled=!$('storage-consent').checked;});
$('local-save').addEventListener('click',()=>act(()=>{if(!$('storage-consent').checked||!clean())return;localStorage.setItem(storageKey,bytes(plan));text('storage-status','Explicit browser copy saved on this device. This is not cloud backup.');status('Browser copy saved.');}));
$('local-restore').addEventListener('click',()=>act(()=>{if(!clean())return;const saved=localStorage.getItem(storageKey);if(!saved){text('storage-status','No saved workspace copy on this device.');return;}if(new Blob([saved]).size>maxBytes)throw Error('Saved browser copy exceeds the size limit.');const next=core.normalize(JSON.parse(saved));replace(next,'Explicit browser copy restored.');text('storage-status','Browser copy was read only after your restore action.');}));
$('local-clear').addEventListener('click',()=>act(()=>{if(!confirm('Forget the saved browser copy? The current in-memory plan remains open.'))return;localStorage.removeItem(storageKey);$('storage-consent').checked=false;$('local-save').disabled=true;text('storage-status','Saved browser copy removed. The current plan remains in memory.');status('Browser copy removed.');}));
all();status('Blank local plan ready. No browser copy has been read or written.');
})();
