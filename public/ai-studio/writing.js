import {initLocalAI} from './local-ml.js';
// Local drafting and production bridge. No language model is called by this module.
const key='lityfied.ai-studio.writing.v1';
const modes=['Screenplay','Episode outline','Character biography','Dialogue','Story','Commercial script','Book trailer','Podcast script','YouTube script','Short-form social script','Caption','Advertising copy','Business proposal','Production brief','Storyboard descriptions','Game dialogue','Spiritual or philosophical story','Multilingual writing assistance','Script revision','Continuity notes'];
function el(tag,text='',attrs={}){const n=document.createElement(tag);n.textContent=text;for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);return n}
function file(name,content,type){const u=URL.createObjectURL(new Blob([content],{type}));const a=el('a','',{href:u,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
export function initWriting(root){
 root.append(el('h3','Writing & showrunner planning'),el('p','Write, revise, checkpoint and export your own drafts. The editor is manual. Optional local AI tools below generate drafts and search notes using verified model files.'));
 const f=(label,input)=>{const l=el('label',label);l.append(input);root.append(l);return input};
 const title=f('Project title',el('input','',{type:'text',maxlength:120,value:'Untitled project'}));
 const mode=f('Draft format',el('select'));for(const m of modes)mode.append(el('option',m,{value:m}));
 const draft=f('Draft text',el('textarea','',{maxlength:24000,rows:12,placeholder:'Write your original draft here…'}));
 const revision=f('Revision note',el('input','',{type:'text',maxlength:120,placeholder:'What changed?'}));
 const counter=el('p','0 words',{role:'status'}),status=el('p','Current edits remain in this tab until explicitly saved.',{role:'status'});
 const save=el('button','Save local checkpoint',{type:'button'}),restore=el('button','Restore selected checkpoint',{type:'button'}),select=el('select','',{'aria-label':'Local version history'}),clear=el('button','Clear saved writing checkpoints',{type:'button'}),exp=el('button','Download draft TXT',{type:'button'}),json=el('button','Download draft JSON',{type:'button'}),kit=el('button','Export Showrunner reference kit',{type:'button'});
 root.append(counter,save,select,restore,clear,exp,json,kit,status);
 const links=el('p');for(const [url,label] of [['/creator-lab/writing.html','Chapter and audiobook planner'],['/creator-lab/screenplay.html','Screenplay planner'],['/creator-lab/showrunner-kit.html','Open Showrunner Kit']]){const a=el('a',label,{href:url});links.append(a,document.createTextNode(' · '))}root.append(links);
 const read=()=>{try{const raw=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(raw)?raw.filter(x=>x&&typeof x.title==='string'&&x.title.length<=120&&modes.includes(x.mode)&&typeof x.draft==='string'&&x.draft.length<=24000&&typeof x.date==='string'&&typeof x.note==='string').slice(-12):[]}catch{return[]}};
 const rows=()=>{let records=read();select.replaceChildren(...records.map((x,i)=>el('option',x.date.slice(0,16)+' · '+x.title+' · '+x.note,{value:String(i)})));restore.disabled=records.length===0};
 const current=()=>({schema:'lityfied-writing-draft',version:1,title:title.value.trim()||'Untitled project',mode:mode.value,draft:draft.value,note:revision.value.trim(),date:new Date().toISOString()});
 const update=()=>{counter.textContent=(draft.value.trim()?draft.value.trim().split(/\s+/u).length:0)+' words · '+draft.value.length+' characters'};
 draft.oninput=update;save.onclick=()=>{try{const records=[...read(),current()].slice(-12);localStorage.setItem(key,JSON.stringify(records));rows();select.value=String(records.length-1);status.textContent='Saved on this device. Up to 12 checkpoints retained.'}catch{status.textContent='Local storage unavailable; use download instead.'}};
 restore.onclick=()=>{const d=read()[Number(select.value)];if(!d)return;if(draft.value&&draft.value!==d.draft&&!confirm('Replace the current unsaved draft?'))return;title.value=d.title;mode.value=d.mode;draft.value=d.draft;revision.value=d.note;update();status.textContent='Checkpoint restored.'};
 clear.onclick=()=>{if(confirm('Clear only this workspace’s saved writing checkpoints? Current on-screen text remains.')){try{localStorage.removeItem(key);rows();status.textContent='Saved writing checkpoints cleared.'}catch{status.textContent='Storage could not be cleared.'}}};
 exp.onclick=()=>file('lityfied-draft.txt',current().title+'\n'+current().mode+'\n\n'+draft.value,'text/plain');json.onclick=()=>file('lityfied-draft.json',JSON.stringify(current(),null,2),'application/json');
 kit.onclick=()=>{const d=current();const clean=s=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g,'').trim();const pack={schema:'lityfied-showrunner-kit',version:1,revision:1,brief:{name:clean(d.title).slice(0,120)||'Untitled project',style:'',tone:'',constraints:clean(d.mode+' draft:\n'+d.draft).slice(0,500)},references:[],history:[]};file('lityfied-showrunner-kit.json',JSON.stringify(pack,null,2),'application/json');status.textContent='Reference kit exported with first 500 characters of production notes. Open Showrunner Kit to import.'};rows();update();initLocalAI(root);
}
