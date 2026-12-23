import {LANG_NAMES,LANGS,COPY,STYLES,buildCommercialPlan,validateCommercialPlan,runtime,timeline,animationProject,productionText} from './commercial-workflow-core.js';
const get=id=>document.getElementById(id);
let lang='en',plan=null,dirty=false;
const langSelect=get('language'),styleSelect=get('style');
for(const code of LANGS){const o=document.createElement('option');o.value=code;o.textContent=LANG_NAMES[code];o.lang=code;langSelect.append(o);}
const status=get('status'),shots=get('shots'),result=get('result');
const text=()=>COPY[lang].ui;
function say(value){status.textContent=value;}
function applyLanguage(){
 const t=text();document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.title=t.title+' | Lityfied Studio';
 for(const node of document.querySelectorAll('[data-copy]'))node.textContent=t[node.dataset.copy];
 const old=styleSelect.value||'cinematic';styleSelect.replaceChildren();
 for(const key of Object.keys(STYLES)){const o=document.createElement('option');o.value=key;o.textContent=t[key];styleSelect.append(o);}styleSelect.value=old;
 get('steps').replaceChildren();for(const step of t.steps){const li=document.createElement('li');li.textContent=step;get('steps').append(li);}
 if(plan)paint();say(dirty?t.changed:plan?t.built:t.empty);
}
function markDirty(){if(!plan)return;dirty=true;update();}
for(const id of ['brand','hook','offer','cta','aspect','style'])get(id).addEventListener('input',markDirty);
langSelect.addEventListener('change',()=>{lang=langSelect.value;if(plan)dirty=true;applyLanguage();});
function inputField(label,control,cls=''){const wrap=document.createElement('label');if(cls)wrap.className=cls;const caption=document.createElement('span');caption.textContent=label;wrap.append(caption,control);return wrap;}
function editControl(tag,val,max,fn){
 const el=document.createElement(tag);el.value=val;el.dir='auto';el.autocomplete='off';el.maxLength=max;if(tag==='textarea')el.rows=2;
 el.addEventListener('input',()=>{fn(el.value);update();});return el;
}
function paint(){
 result.hidden=!plan;if(!plan){shots.replaceChildren();return;}
 const t=text();shots.replaceChildren();
 plan.shots.forEach((s,i)=>{
   const div=document.createElement('article');div.className='shot';
   const head=document.createElement('div');head.className='shot-heading';
   const title=document.createElement('h3');title.textContent=(i+1)+'. '+s.role;
   const range=document.createElement('span');range.className='shot-time';range.dataset.range=String(i);head.append(title,range);
   const grid=document.createElement('div');grid.className='shot-grid';
   const dur=document.createElement('input');dur.type='number';dur.min='1';dur.max='20';dur.step='1';dur.value=s.seconds;dur.setAttribute('aria-label',t.duration+' '+(i+1));dur.addEventListener('input',()=>{s.seconds=dur.value===''?0:Number(dur.value);update();});
   const titleValue=editControl('input',s.title,100,v=>s.title=v);titleValue.type='text';
   const caption=editControl('textarea',s.caption,240,v=>s.caption=v);
   const dir=editControl('textarea',s.direction,600,v=>s.direction=v);dir.rows=3;
   grid.append(inputField(t.duration,dur),inputField(t.sceneTitle,titleValue),inputField(t.caption,caption,'direction'),inputField(t.direction,dir,'direction'));
   div.append(head,grid);shots.append(div);
 });
 update();
}
function stamp(s){return '00:'+String(s).padStart(2,'0');}
function update(){
 const t=text();if(!plan)return;
 get('runtime').textContent=t.runtime+': '+runtime(plan)+' / 30';
 timeline(plan).forEach((r,i)=>{const node=shots.querySelector('[data-range="'+i+'"]');if(node)node.textContent=stamp(r.start)+'–'+stamp(r.end);});
 let ok=!dirty,issue=dirty?t.changed:'';
 try{validateCommercialPlan(plan);}catch(e){ok=false;issue=e.message;}
 get('txt').disabled=!ok;get('json').disabled=!ok;if(issue)say(issue);else say(t.built);
}
get('build').addEventListener('click',()=>{
 try{plan=buildCommercialPlan({lang,brand:get('brand').value,hook:get('hook').value,offer:get('offer').value,cta:get('cta').value,aspect:get('aspect').value,style:styleSelect.value});dirty=false;paint();say(text().built);}
 catch(e){say(e.message);if(plan){dirty=true;update();}}
});
get('reset').addEventListener('click',()=>{if(!confirm(text().clear))return;plan=null;dirty=false;for(const id of ['brand','hook','offer','cta'])get(id).value='';get('aspect').value='16:9';styleSelect.value='cinematic';paint();say(text().empty);});
function save(name,content,type){
 const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);say(text().done);
}
function dl(kind){if(!plan||dirty)return;try{validateCommercialPlan(plan);if(kind==='txt')save('lityfied-commercial-30s.txt',productionText(plan),'text/plain;charset=utf-8');
 else save('lityfied-commercial-30s.lityfied-animation.json',JSON.stringify(animationProject(plan),null,2),'application/json;charset=utf-8');}catch(e){say(e.message);}}
get('txt').addEventListener('click',()=>dl('txt'));get('json').addEventListener('click',()=>dl('json'));
applyLanguage();
