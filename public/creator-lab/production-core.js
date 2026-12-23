(function(root){
'use strict';
const schema='lityfied-production-plan', version=1;
const phases=Object.freeze(['Concept','Pre-production','Production','Post-production','Review','Delivery']);
const states=Object.freeze(['Planned','In progress','Needs revision','Ready for review','Reviewed locally']);
const kinds=Object.freeze(['Film','Episode / series','Commercial','Social video','Game / interactive','Other']);
const qaKeys=Object.freeze([
 ['rights','Script, visual, music and performer permissions'],
 ['picture','Picture and continuity review'],['audio','Audio clarity and synchronization'],
 ['captions','Caption accuracy and accessibility'],['format','Runtime and export specifications'],
 ['safety','Audience, family and brand safety'],['playback','Playback on intended devices'],
 ['delivery','Recipient and approved delivery requirements']
]);
const qaStates=Object.freeze(['Not reviewed','Needs fixes','Passed (manual)']);
const id=(prefix='item')=>prefix+'-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
function fail(ok,message){if(!ok)throw Error(message);}
function text(value,label,limit=300,required=false){fail(typeof value==='string'&&value.length<=limit&&(!required||value.trim())&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value),'Invalid '+label+'.');return value;}
function date(value,label){text(value,label,10);if(value==='')return value;fail(/^\d{4}-\d{2}-\d{2}$/.test(value)&&!isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value,'Invalid '+label+'.');return value;}
function num(x,min,max,label){fail(Number.isInteger(x)&&x>=min&&x<=max,'Invalid '+label+'.');return x;}
function option(x,choices,label){fail(choices.includes(x),'Invalid '+label+'.');return x;}
function safeId(x,label,seen){fail(typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(x)&&!seen.has(x),'Invalid or duplicate '+label+'.');seen.add(x);return x;}
function fresh(){return {schema,version,revision:1,project:{title:'Untitled project',kind:'Film',phase:'Concept',logline:'',audience:'',language:'',format:'',targetSeconds:0,startDate:'',deadline:''},scenes:[],qa:qaKeys.map(([key])=>({key,status:'Not reviewed',evidence:''})),history:[]};}
function newScene(){return {id:id('scene'),title:'New scene',phase:'Pre-production',status:'Planned',seconds:0,due:'',notes:'',shots:[]};}
function newShot(){return {id:id('shot'),title:'New shot',status:'Planned',seconds:0,due:'',notes:''};}
function normalize(raw){
 fail(raw&&typeof raw==='object'&&!Array.isArray(raw)&&raw.schema===schema&&raw.version===version,'Unsupported production plan format or version.');
 const revision=num(raw.revision,1,1000000,'revision'),p=raw.project;
 fail(p&&typeof p==='object','Missing project metadata.');
 const project={title:text(p.title,'project title',120,true),kind:option(p.kind,kinds,'project type'),phase:option(p.phase,phases,'production phase'),logline:text(p.logline,'logline',500),audience:text(p.audience,'audience',150),language:text(p.language,'language',80),format:text(p.format,'delivery format',120),targetSeconds:num(p.targetSeconds,0,43200,'target runtime'),startDate:date(p.startDate,'start date'),deadline:date(p.deadline,'deadline')};
 fail(!project.startDate||!project.deadline||project.startDate<=project.deadline,'Deadline must not precede project start.');
 fail(Array.isArray(raw.scenes)&&raw.scenes.length<=100,'Use at most 100 scenes.');
 const seen=new Set(), shotCount=raw.scenes.reduce((n,s)=>n+(Array.isArray(s?.shots)?s.shots.length:0),0);
 fail(shotCount<=800,'Use at most 800 shots.');
 const scenes=raw.scenes.map(s=>{
  fail(s&&Array.isArray(s.shots)&&s.shots.length<=800,'Missing scene shot list.');
  return {id:safeId(s.id,'scene ID',seen),title:text(s.title,'scene title',120,true),phase:option(s.phase,phases,'scene phase'),status:option(s.status,states,'scene status'),seconds:num(s.seconds,0,43200,'scene seconds'),due:date(s.due,'scene due date'),notes:text(s.notes,'scene notes',800),shots:s.shots.map(t=>{
   fail(t&&typeof t==='object','Invalid shot.');
   return {id:safeId(t.id,'shot ID',seen),title:text(t.title,'shot title',120,true),status:option(t.status,states,'shot status'),seconds:num(t.seconds,0,43200,'shot seconds'),due:date(t.due,'shot due date'),notes:text(t.notes,'shot notes',800)};
  })};
 });
 fail(Array.isArray(raw.qa)&&raw.qa.length===qaKeys.length,'Invalid QA checklist.');
 const qa=qaKeys.map(([key])=>{
  const rows=raw.qa.filter(q=>q?.key===key);fail(rows.length===1,'Missing or duplicate QA check.');
  const row=rows[0],status=option(row.status,qaStates,'QA status'),evidence=text(row.evidence,'QA evidence',500);
  fail(status==='Not reviewed'||evidence.trim(),'Record a note before marking a manual QA result.');
  return {key,status,evidence};
 });
 fail(Array.isArray(raw.history)&&raw.history.length<=20,'Invalid revision history.');
 let prev=1;
 const history=raw.history.map(h=>{
  fail(h&&typeof h==='object','Invalid revision entry.');
  const v=num(h.revision,2,revision,'historical revision');fail(v>prev,'Revision history must be in order.');prev=v;
  return {revision:v,date:date(h.date,'revision date'),note:text(h.note,'revision note',300,true)};
 });
 fail((revision===1&&history.length===0)||(revision>1&&history.length>0&&history.at(-1).revision===revision),'Revision history is incomplete.');
 return {schema,version,revision,project,scenes,qa,history};
}
function nextRevision(plan,note,day){const p=normalize(plan);fail(p.revision<1000000,'Revision limit reached.');p.revision++;p.history.push({revision:p.revision,date:date(day,'revision date'),note:text(note,'revision note',300,true)});p.history=p.history.slice(-20);return normalize(p);}
function importScreenplay(raw){
 fail(raw&&raw.version===1&&raw.status==='planning-only'&&Array.isArray(raw.scenes)&&raw.scenes.length>0&&raw.scenes.length<=100,'Expected a screenplay studio planning manifest (version 1, up to 100 scenes).');
 const p=fresh();p.project.title=text(raw.title,'screenplay title',120,true);
 p.project.phase='Pre-production';p.project.targetSeconds=num(raw.targetMinutes,1,120,'target minutes')*60;
 p.project.format=raw.targetResolution==='4K'?'4K mastering target':'1080p target';
 // Import structural timing only. Screenplay text, original dialogue and arbitrary
 // source metadata intentionally do not enter this browser planner.
 p.scenes=raw.scenes.map(src=>{
  fail(src&&Array.isArray(src.shotSlots)&&src.shotSlots.length<=800,'Missing screenplay shot slots.');
  const scene=newScene();scene.title=text(src.heading,'scene heading',240,true).slice(0,120);scene.seconds=num(src.durationSeconds,1,43200,'scene duration');
  scene.shots=src.shotSlots.map((slot,j)=>({...newShot(),title:'Planned shot slot '+(j+1),seconds:num(slot?.durationSeconds,1,10,'shot duration')}));
  return scene;
 });
 return normalize(p);
}
function metrics(plan){const p=normalize(plan),shots=p.scenes.flatMap(s=>s.shots),sceneSeconds=p.scenes.reduce((n,s)=>n+s.seconds,0),shotSeconds=shots.reduce((n,s)=>n+s.seconds,0);return {scenes:p.scenes.length,shots:shots.length,sceneSeconds,shotSeconds,reviewed:shots.filter(x=>x.status==='Reviewed locally').length,qaPassed:p.qa.filter(q=>q.status==='Passed (manual)').length,qaTotal:p.qa.length};}
function schedule(plan){const p=normalize(plan),rows=[];for(const s of p.scenes){if(s.due)rows.push({date:s.due,kind:'Scene',title:s.title,status:s.status});for(const t of s.shots)if(t.due)rows.push({date:t.due,kind:'Shot',title:s.title+' / '+t.title,status:t.status});}if(p.project.deadline)rows.push({date:p.project.deadline,kind:'Project target',title:p.project.title,status:p.project.phase});return rows.sort((a,b)=>a.date.localeCompare(b.date)||a.kind.localeCompare(b.kind));}
function demo(){const p=fresh();p.project={...p.project,title:'Example: The Quiet Threshold',kind:'Social video',phase:'Pre-production',logline:'A fictional lantern marks the beginning of a journey.',targetSeconds:12,format:'16:9 storyboard target'};const a=newScene(),b=newScene();a.title='Opening frame';a.seconds=6;a.shots=[{...newShot(),title:'Wide establishing composition',seconds:6}];b.title='Closing frame';b.seconds=6;b.shots=[{...newShot(),title:'Title card',seconds:6}];p.scenes=[a,b];return normalize(p);}
const api={schema,version,phases,states,kinds,qaKeys,qaStates,fresh,newScene,newShot,normalize,nextRevision,importScreenplay,metrics,schedule,demo};
if(typeof module==='object'&&module.exports)module.exports=api;else root.LityfiedProduction=api;
})(typeof globalThis!=='undefined'?globalThis:this);
