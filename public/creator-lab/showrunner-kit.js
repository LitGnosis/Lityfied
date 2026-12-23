'use strict';
(()=>{
const $=id=>document.getElementById(id), storage='lityfied.showrunner-kit.v1';
const types=['Character','Location','Brand asset','Voice / music','Prop / costume'], rights=['Not reviewed','Needs permission','Reviewed locally'];
const langs=['en','es','pt','fr','hi','ar'],localeNames={en:'English',es:'Español',pt:'Português',fr:'Français',hi:'हिन्दी',ar:'العربية'};
const styles=['2D cinematic animation','3D stylized animation','Motion comic','Cinematic realism'];
const assetTypes=['image/png','image/jpeg','image/webp','audio/wav','audio/mpeg','audio/ogg','audio/mp4','audio/x-wav','audio/x-m4a'];
const limit=10*1024*1024;
const emptyVoice=()=>({id:'',pronunciation:'',rights:'Not reviewed',evidence:''});
const fresh=()=>({schema:'lityfied-showrunner-kit',version:1,revision:1,brief:{name:'Untitled project',style:'',tone:'',constraints:''},references:[],history:[]});
function text(v,n,required=false){if(typeof v!=='string'||v.length>n||required&&!v.trim()||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v))throw Error('Invalid or oversized text.');return v.trim()}
function normalize(raw){
 if(!raw||raw.schema!=='lityfied-showrunner-kit'||raw.version!==1||!Number.isInteger(raw.revision)||raw.revision<1||raw.revision>1000000||!raw.brief||!Array.isArray(raw.references)||raw.references.length>30||!Array.isArray(raw.history)||raw.history.length>20)throw Error('Invalid kit schema or limits.');
 const b=raw.brief, seen=new Set();
 const references=raw.references.map(r=>{
  if(!r||typeof r.id!=='string'||!/^ref-[a-z0-9-]{1,95}$/.test(r.id)||seen.has(r.id)||!types.includes(r.kind)||!rights.includes(r.rights))throw Error('Invalid or duplicate reference.');
  seen.add(r.id);
  const evidence=text(r.evidence,300,r.rights==='Reviewed locally');
  const assets=r.assets===undefined?[]:r.assets;
  if(!Array.isArray(assets)||assets.length>5)throw Error('Maximum five asset fingerprints.');
  const fingerprints=assets.map(a=>{
   if(!a||!Number.isInteger(a.size)||a.size<1||a.size>limit||!assetTypes.includes(a.type)||typeof a.sha256!=='string'||!/^[0-9a-f]{64}$/.test(a.sha256))throw Error('Invalid asset fingerprint metadata.');
   return {label:text(a.label,120,true),type:a.type,size:a.size,sha256:a.sha256};
  });
  if(new Set(fingerprints.map(a=>a.sha256)).size!==fingerprints.length)throw Error('Duplicate asset fingerprints.');
  const variants=Object.fromEntries(styles.map(style=>[style,text(r.variants?.[style]??'',300)]));
  const voices=Object.fromEntries(langs.map(lang=>{
   const v=r.voices?.[lang]??emptyVoice();if(!rights.includes(v.rights))throw Error('Invalid voice permission status.');
   const id=text(v.id,120,v.rights==='Reviewed locally'),pronunciation=text(v.pronunciation,160),evidence=text(v.evidence,200,v.rights==='Reviewed locally');
   return [lang,{id,pronunciation,rights:v.rights,evidence}];
  }));
  return {id:r.id,kind:r.kind,name:text(r.name,120,true),description:text(r.description,600,true),source:text(r.source,120),rights:r.rights,evidence,assets:fingerprints,variants,voices};
 });
 let prev=1;
 const history=raw.history.map(h=>{
  if(!h||!Number.isInteger(h.revision)||h.revision<=prev||h.revision>raw.revision||typeof h.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(h.date))throw Error('Invalid revision checkpoint.');
  prev=h.revision;return {revision:h.revision,date:h.date,note:text(h.note,300,true)};
 });
 if((raw.revision===1&&history.length)||(raw.revision>1&&history.at(-1)?.revision!==raw.revision))throw Error('Incomplete revision history.');
 return {schema:raw.schema,version:1,revision:raw.revision,brief:{name:text(b.name,120,true),style:text(b.style,500),tone:text(b.tone,500),constraints:text(b.constraints,500)},references,history};
}
let kit=fresh(), editing=null, planned=[], assetDraft=[], assetEpoch=0;
const fields=(label,element)=>{const l=document.createElement('label');l.textContent=label;l.append(element);return l;};
function input(id,max,dir='auto'){const t=document.createElement('input');t.id=id;t.maxLength=max;t.dir=dir;return t;}
for(const [i,style] of styles.entries())$('style-variants').append(fields(style+' continuity notes',input('variant-'+i,300)));
for(const lang of langs){
 const group=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=lang.toUpperCase()+' · '+localeNames[lang];group.append(legend);
 group.append(fields('Engine / approved stock voice ID',input('voice-'+lang,120)),fields('Local name / pronunciation',input('pronunciation-'+lang,160,lang==='ar'?'rtl':'auto')));
 const select=document.createElement('select');select.id='voice-rights-'+lang;select.replaceChildren(...rights.map(r=>new Option(r,r)));group.append(fields('Voice permission review',select),fields('Evidence / limits',input('voice-evidence-'+lang,200,lang==='ar'?'rtl':'auto')));$('voice-register').append(group);
}
function assetMagic(array,type){
 const b=new Uint8Array(array),ascii=(offset,n)=>String.fromCharCode(...b.slice(offset,offset+n));
 if(type==='image/png')return b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
 if(type==='image/jpeg')return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
 if(type==='image/webp')return ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP';
 if(type==='audio/wav'||type==='audio/x-wav')return ascii(0,4)==='RIFF'&&ascii(8,4)==='WAVE';
 if(type==='audio/mpeg')return ascii(0,3)==='ID3'||(b.length>=2&&b[0]===255&&(b[1]&224)===224);
 if(type==='audio/ogg')return ascii(0,4)==='OggS';
 if(type==='audio/mp4'||type==='audio/x-m4a')return ascii(4,4)==='ftyp';
 return false;
}
function renderAssets(){
 $('assets').replaceChildren(...assetDraft.map((a,i)=>{
  const li=document.createElement('li');li.textContent=a.label+' · '+a.type+' · '+a.size+' bytes · SHA-256 '+a.sha256;
  const button=document.createElement('button');button.type='button';button.textContent='Remove fingerprint';button.addEventListener('click',()=>{assetDraft.splice(i,1);renderAssets();});li.append(document.createElement('br'),button);return li;
 }));
}
$('asset-add').addEventListener('click',async()=>{
 try {
  const f=$('asset-file').files[0], label=text($('asset-label').value,120,true), epoch=++assetEpoch;
  if(!f||!assetTypes.includes(f.type)||f.size<1||f.size>limit)throw Error('Choose an approved image or audio format no larger than 10 MiB.');
  if(assetDraft.length>=5)throw Error('Maximum five asset fingerprints.');
  $('asset-status').textContent='Calculating local SHA-256…';
  const bytes=await f.arrayBuffer();if(!assetMagic(bytes,f.type))throw Error('File signature does not match the selected media format.');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(epoch!==assetEpoch)return;
  if(assetDraft.some(a=>a.sha256===hash))throw Error('This exact file fingerprint is already present.');
  assetDraft.push({label,type:f.type,size:f.size,sha256:hash});$('asset-file').value='';$('asset-label').value='';renderAssets();$('asset-status').textContent='Fingerprint added. File bytes not retained.';
 }catch(e){$('asset-file').value='';$('asset-status').textContent=e.message;}
});
function extraFields(){
 return {assets:assetDraft.map(a=>({...a})),variants:Object.fromEntries(styles.map((style,i)=>[style,$('variant-'+i).value])),voices:Object.fromEntries(langs.map(lang=>[lang,{id:$('voice-'+lang).value,pronunciation:$('pronunciation-'+lang).value,rights:$('voice-rights-'+lang).value,evidence:$('voice-evidence-'+lang).value}]))};
}
function loadExtra(r){
 assetEpoch++;assetDraft=(r.assets??[]).map(a=>({...a}));renderAssets();$('asset-status').textContent='';$('asset-file').value='';$('asset-label').value='';
 styles.forEach((style,i)=>$('variant-'+i).value=r.variants?.[style]??'');
 langs.forEach(lang=>{const v=r.voices?.[lang]??emptyVoice();$('voice-'+lang).value=v.id;$('pronunciation-'+lang).value=v.pronunciation;$('voice-rights-'+lang).value=v.rights;$('voice-evidence-'+lang).value=v.evidence;});
}
const status=s=>$('status').textContent=s;
function save(){kit=normalize(kit);if($('remember').checked){try{localStorage.setItem(storage,JSON.stringify(kit))}catch(err){$('remember').checked=false;throw Error('Local storage unavailable. Download the kit instead.')}}}
function update(){
 const selected=new Set([...$('checks').querySelectorAll('input:checked')].map(e=>e.value));
 for(const k of ['name','style','tone','constraints'])$(k).value=kit.brief[k];
 $('refs').replaceChildren();$('checks').replaceChildren();
 kit.references.forEach(r=>{
  const item=document.createElement('li'),label=document.createElement('strong');
  label.textContent=r.kind+' · '+r.name+' · '+r.rights;item.append(label,document.createElement('br'),document.createTextNode(r.description+' — '+r.evidence+' · '+r.assets.length+' asset fingerprints · '+langs.filter(lang=>r.voices[lang].id).length+' voice IDs'));
  for(const [name,run] of [['Edit',()=>edit(r)],['Remove',()=>{try{kit.references=kit.references.filter(x=>x.id!==r.id);resetRef();save();update();status('Reference removed.')}catch(e){status(e.message)}}]]){
   const button=document.createElement('button');button.type='button';button.textContent=name;button.onclick=run;item.append(document.createElement('br'),button);
  }
  $('refs').append(item);
  const c=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.value=r.id;input.checked=selected.has(r.id);c.append(input,document.createTextNode(r.name));$('checks').append(c);
 });
 $('revision').textContent='Revision '+kit.revision+' · '+kit.references.length+' references';
 $('history').replaceChildren(...kit.history.map(h=>{const li=document.createElement('li');li.textContent='R'+h.revision+' · '+h.date+' · '+h.note;return li}));
}
function resetRef(){editing=null;$('reference').reset();loadExtra({});$('ref-submit').textContent='Add reference';$('cancel').hidden=true}
function edit(r){editing=r.id;$('kind').value=r.kind;$('refname').value=r.name;$('desc').value=r.description;$('source').value=r.source;$('rights').value=r.rights;$('evidence').value=r.evidence;loadExtra(r);$('ref-submit').textContent='Update reference';$('cancel').hidden=false;$('refname').focus()}
function download(name,text,type){const u=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)}
async function read(file){if(!file||file.size>256*1024)throw Error('Select a JSON file under 256 KB.');return JSON.parse(await file.text())}
$('brief').onsubmit=e=>{e.preventDefault();try{const brief={};for(const k of ['name','style','tone','constraints'])brief[k]=text($(k).value,k==='name'?120:500,k==='name');kit=normalize({...kit,brief});save();update();status('Brief saved in your kit.')}catch(e){status(e.message)}};
$('reference').onsubmit=e=>{e.preventDefault();try{const r={id:editing||'ref-'+crypto.randomUUID(),kind:$('kind').value,name:$('refname').value,description:$('desc').value,source:$('source').value,rights:$('rights').value,evidence:$('evidence').value,...extraFields()};const refs=editing?kit.references.map(old=>old.id===editing?r:old):[...kit.references,r];kit=normalize({...kit,references:refs});save();resetRef();update();status('Reference saved.')}catch(e){status(e.message)}};
$('cancel').onclick=resetRef;
$('plan').onchange=async e=>{try{const p=LityfiedProduction.normalize(await read(e.target.files[0]));planned=p.scenes.flatMap(s=>s.shots.map(t=>({title:s.title+' / '+t.title,notes:t.notes,seconds:t.seconds})));$('shots').replaceChildren(new Option('Choose one shot',''),...planned.map((t,i)=>new Option(t.title,String(i))));status(planned.length+' planner shots available for reference. No planner changes were made.')}catch(e){status('Planner import rejected: '+e.message)}finally{e.target.value=''}};
$('shots').onchange=()=>{const i=$('shots').value;if(i!==''){const t=planned[Number(i)];$('action').value=(t.title+' · '+t.seconds+' seconds\n'+t.notes).slice(0,800)}};
$('compose').onclick=()=>{try{const action=text($('action').value,800,true), b=kit.brief;const ids=new Set([...$('checks').querySelectorAll('input:checked')].map(e=>e.value));const refs=kit.references.filter(r=>ids.has(r.id));const prompt=['PROJECT: '+b.name,'SHOT ACTION: '+action,'VISUAL STYLE: '+b.style,'TONE / AUDIENCE: '+b.tone,'CONTINUITY CONSTRAINTS: '+b.constraints,...refs.map(r=>[r.kind.toUpperCase()+': '+r.name,r.description,'Reference identifier: '+r.source,'Permission status: '+r.rights+' — '+r.evidence,...styles.filter(s=>r.variants[s]).map(s=>s+': '+r.variants[s]),...r.assets.map(a=>'Reference fingerprint '+a.label+' SHA-256 '+a.sha256),...langs.filter(l=>r.voices[l].id).map(l=>l.toUpperCase()+' voice '+r.voices[l].id+'; pronunciation '+r.voices[l].pronunciation+'; review '+r.voices[l].rights+' — '+r.voices[l].evidence)].join('\n')),'REVIEW: This is a draft. Do not use restricted assets; verify permissions, character consistency and final picture/audio before publication.'].join('\n\n');$('prompt').value=text(prompt,18000,true);$('export-prompt').disabled=false;status('Draft composed locally. Review before exporting.')}catch(e){status(e.message)}};
$('prompt').oninput=()=>{$('export-prompt').disabled=!$('prompt').value.trim()};
$('export-prompt').onclick=()=>{try{download('lityfied-shot-prompt.txt',text($('prompt').value,18000,true),'text/plain');status('Prompt download created.')}catch(e){status(e.message)}};
$('rev').onclick=()=>{try{const note=text($('note').value,300,true),revision=kit.revision+1;kit=normalize({...kit,revision,history:[...kit.history,{revision,date:new Date().toISOString().slice(0,10),note}].slice(-20)});save();$('note').value='';update();status('Revision checkpoint saved.')}catch(e){status(e.message)}};
$('import').onchange=async e=>{try{const candidate=normalize(await read(e.target.files[0]));kit=candidate;resetRef();save();update();status('Kit imported. Review rights notes before reuse.')}catch(e){status('Kit import rejected: '+e.message)}finally{e.target.value=''}};
$('export').onclick=()=>{try{download('lityfied-showrunner-kit.json',JSON.stringify(normalize(kit),null,2),'application/json');status('Kit download created.')}catch(e){status(e.message)}};
$('remember').onchange=()=>{try{if($('remember').checked){save();status('Kit stored on this device.')}else{localStorage.removeItem(storage);status('Local saved copy removed. Current in-memory kit remains.')}}catch(e){status(e.message)}};
$('restore').onclick=()=>{try{const raw=localStorage.getItem(storage);if(!raw)throw Error('No remembered kit.');kit=normalize(JSON.parse(raw));resetRef();$('remember').checked=true;update();status('Remembered kit restored locally.')}catch(e){status(e.message)}};
$('clear').onclick=()=>{try{localStorage.removeItem(storage);$('remember').checked=false;status('Remembered copy cleared; current kit remains in memory.')}catch(e){status(e.message)}};
loadExtra({});update();
})();
