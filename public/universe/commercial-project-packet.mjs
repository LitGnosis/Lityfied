import {BRIEF_SCHEMA,BRIEF_KEYS,LANGUAGES,MILESTONES,STATES,STATE_LABELS,NOTE_KEYS,MAX_PACKET_BYTES,blankPacket,normalizeBrief,normalizePacket,parseProjectFile,projectSummary} from './commercial-project-packet-core.mjs';
const el=id=>document.getElementById(id);
const box=el('project-packet'),controls=el('packet-controls');
if(box&&controls){
 const input=el('packet-file'),project=el('packet-project'),feedback=el('packet-feedback'),source=el('packet-source'),language=el('packet-languages'),milestone=el('packet-milestones');
 let currentBrief=null,openSequence=0;
 const message=s=>{feedback.textContent=s;};
 const add=(tag,attrs={},value='')=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);e.textContent=value;return e;};
 const languageFields=new Map(),milestoneFields=new Map();
 for(const code of LANGUAGES){
  const check=add('input',{type:'checkbox',value:code}),label=add('label');
  label.append(check,document.createTextNode(' '+({EN:'English',ES:'Spanish',PT:'Portuguese',FR:'French',HI:'Hindi',AR:'Arabic'}[code])));language.append(label);languageFields.set(code,check);
 }
 for(const [id,label] of MILESTONES){
  const group=add('fieldset',{'class':'packet-stage'}),legend=add('legend',{},label),select=add('select',{id:'packet-state-'+id}),date=add('input',{id:'packet-date-'+id,type:'date',min:'2000-01-01',max:'2099-12-31'});
  for(const state of STATES)select.append(add('option',{value:state},STATE_LABELS[state]));
  group.append(legend,add('label',{for:select.id},'Your local status'),select,add('label',{for:date.id},'Requested date (optional)'),date);milestone.append(group);milestoneFields.set(id,{select,date});
 }
 const noteFields=new Map(NOTE_KEYS.map(k=>[k,el('packet-note-'+k)]));
 const showBrief=()=>{source.value=currentBrief?BRIEF_KEYS.map(k=>k+': '+currentBrief.fields[k]).join('\n'):'No source brief selected. You can still prepare a project packet.';};
 function apply(packet){
  currentBrief=packet.brief;project.value=packet.project;showBrief();
  for(const [code,field] of languageFields)field.checked=packet.languages.includes(code);
  for(const m of packet.milestones){const f=milestoneFields.get(m.id);f.select.value=m.state;f.date.value=m.date;}
  for(const [k,f] of noteFields)f.value=packet.notes[k];
 }
 const fieldIds=['brief-intent','brief-package','brief-industry','brief-project','brief-audience','brief-format','brief-date','brief-budget','brief-region','brief-materials'];
 const fromPage=()=>normalizeBrief({schema:BRIEF_SCHEMA,createdAt:new Date().toISOString(),fields:Object.fromEntries(BRIEF_KEYS.map((k,i)=>[k,(el(fieldIds[i])?.value||'').trim()]))});
 const collect=()=>normalizePacket({...blankPacket(),project:project.value,brief:currentBrief,languages:LANGUAGES.filter(k=>languageFields.get(k).checked),milestones:MILESTONES.map(([id])=>({id,state:milestoneFields.get(id).select.value,date:milestoneFields.get(id).date.value})),notes:Object.fromEntries([...noteFields].map(([k,v])=>[k,v.value]))});
 el('packet-use-brief').addEventListener('click',()=>{
  openSequence++;
  try{const brief=fromPage();currentBrief=brief;project.value=brief.fields.project;showBrief();message('Current brief copied locally. Milestone and review notes were kept. Nothing submitted.');}
  catch{message('Add a project or organization name in the creative brief above first.');}
 });
 input.addEventListener('change',async()=>{
  const file=input.files?.[0];input.value='';if(!file)return;
  const sequence=++openSequence;
  if(!file.name.toLowerCase().endsWith('.json')||file.size>MAX_PACKET_BYTES){message('Choose a supported .json project file under 32 KB. Nothing loaded.');return;}
  // Reopening is explicit and entirely in-memory. Invalid input must not replace the current draft.
  try{const next=parseProjectFile(await file.text());if(sequence!==openSequence)return;apply(next);message('Local project file opened and editable. Nothing uploaded.');}
  catch{if(sequence===openSequence)message('Unable to open this project file: unsupported schema or invalid fields. Current draft retained.');}
 });
 const download=(content,type,filename)=>{const url=URL.createObjectURL(new Blob([content],{type}));const link=add('a',{href:url,download:filename});document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const saving=(fn)=>{try{fn(collect());message('Downloaded to your device. Review, share by choice, and arrange written confirmation separately. Nothing submitted.');}catch{message('Add a project name and check dates or other fields first.');}};
 el('packet-download').addEventListener('click',()=>saving(p=>download(JSON.stringify(p,null,2)+'\n','application/json','lityfied-project-kickoff.json')));
 el('packet-summary').addEventListener('click',()=>saving(p=>download(projectSummary(p)+'\n','text/plain;charset=utf-8','lityfied-project-kickoff.txt')));
 el('packet-clear').addEventListener('click',()=>{openSequence++;apply(blankPacket());input.value='';message('Planning fields cleared from this page. Previously downloaded files remain on your device.');project.focus();});
 showBrief();controls.hidden=false;
}
