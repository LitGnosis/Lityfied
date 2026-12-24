// Local planning data only. Never treat a file, status or checked box as a
// verified identity, contract, purchase, permission, approval or deliverable.
export const BRIEF_SCHEMA='lityfied-commercial-brief/v1';
export const PACKET_SCHEMA='lityfied-commercial-kickoff/v1';
export const MAX_PACKET_BYTES=32768;
const briefLimits={intent:80,service:120,industry:120,project:120,audience:360,format:120,targetDate:80,budget:80,region:100,materials:300};
export const BRIEF_KEYS=Object.freeze(Object.keys(briefLimits));
export const LANGUAGES=Object.freeze(['EN','ES','PT','FR','HI','AR']);
export const MILESTONES=Object.freeze([
 ['scope','Scope and written quote'],['rights','Materials and usage rights'],['concept','Concept and first cut'],
 ['revision','Revision review'],['final','Final deliverables'],['handoff','Handoff checklist']
].map(Object.freeze));
export const STATES=Object.freeze(['to_plan','planned','feedback_needed','reviewed_locally']);
export const STATE_LABELS=Object.freeze({to_plan:'To plan',planned:'Planned',feedback_needed:'Feedback needed',reviewed_locally:'Reviewed locally'});
const noteLimits={deliverables:600,rights:600,revisions:600,handoff:600};
export const NOTE_KEYS=Object.freeze(Object.keys(noteLimits));
const exactKeys=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const isText=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(v);
const clean=(v,max)=>{if(!isText(v,max))throw new Error('Invalid text field.');return v.trim();};
const fieldObject=(o,limits)=>{const keys=Object.keys(limits);if(!exactKeys(o,keys))throw new Error('Invalid or unsupported fields.');return Object.fromEntries(keys.map(k=>[k,clean(o[k],limits[k])]));};
function validDate(v){
 if(v==='')return true;
 if(typeof v!=='string'||!/^20\d\d-\d\d-\d\d$/.test(v))return false;
 const ms=Date.parse(v+'T00:00:00Z');return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===v;
}
export function normalizeBrief(o){
 if(!exactKeys(o,['schema','createdAt','fields'])||o.schema!==BRIEF_SCHEMA||typeof o.createdAt!=='string'||o.createdAt.length>32||!Number.isFinite(Date.parse(o.createdAt)))throw new Error('Unsupported project brief.');
 const fields=fieldObject(o.fields,briefLimits);
 if(!fields.project)throw new Error('A project name is required.');
 return {schema:BRIEF_SCHEMA,createdAt:new Date(o.createdAt).toISOString(),fields};
}
export function blankPacket(brief=null){
 const normalized=brief===null?null:normalizeBrief(brief);
 return {schema:PACKET_SCHEMA,reviewOnly:true,project:normalized?.fields.project||'',brief:normalized,languages:[],
  milestones:MILESTONES.map(([id])=>({id,state:'to_plan',date:''})),notes:Object.fromEntries(NOTE_KEYS.map(k=>[k,'']))};
}
export function normalizePacket(o){
 if(!exactKeys(o,['schema','reviewOnly','project','brief','languages','milestones','notes'])||o.schema!==PACKET_SCHEMA||o.reviewOnly!==true)throw new Error('Unsupported project packet.');
 const project=clean(o.project,120);if(!project)throw new Error('A project name is required.');
 const brief=o.brief===null?null:normalizeBrief(o.brief);
 if(!Array.isArray(o.languages)||o.languages.some(x=>!LANGUAGES.includes(x))||new Set(o.languages).size!==o.languages.length)throw new Error('Unsupported language selection.');
 if(!Array.isArray(o.milestones)||o.milestones.length!==MILESTONES.length)throw new Error('Invalid milestone list.');
 const milestones=o.milestones.map((m,i)=>{
  if(!exactKeys(m,['id','state','date'])||m.id!==MILESTONES[i][0]||!STATES.includes(m.state)||!validDate(m.date))throw new Error('Invalid milestone.');
  return {id:m.id,state:m.state,date:m.date};
 });
 return {schema:PACKET_SCHEMA,reviewOnly:true,project,brief,languages:LANGUAGES.filter(l=>o.languages.includes(l)),milestones,notes:fieldObject(o.notes,noteLimits)};
}
export function parseProjectFile(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_PACKET_BYTES)throw new Error('The local JSON file is too large.');
 let parsed;try{parsed=JSON.parse(text);}catch{throw new Error('Choose a valid project JSON file.');}
 if(parsed?.schema===BRIEF_SCHEMA)return blankPacket(parsed);
 return normalizePacket(parsed);
}
export function projectSummary(o){
 const p=normalizePacket(o),lines=['LITYFIED STUDIO — PRIVATE PROJECT PLANNING DRAFT','Review only; not submitted, booked, contracted, approved or paid.','Project: '+p.project,'Requested languages: '+(p.languages.join(', ')||'To discuss')];
 if(p.brief){lines.push('','Source brief');for(const key of BRIEF_KEYS)lines.push(key+': '+(p.brief.fields[key]||'To discuss'));}
 lines.push('','Local milestone notes (not studio confirmations):');
 for(const [i,[,label]] of MILESTONES.entries()){const m=p.milestones[i];lines.push(label+': '+STATE_LABELS[m.state]+(m.date?' · requested '+m.date:''));}
 lines.push('','Requested deliverables: '+(p.notes.deliverables||'To discuss'),'Materials and rights: '+(p.notes.rights||'To review'),'Revision requests: '+(p.notes.revisions||'To discuss'),'Handoff requirements: '+(p.notes.handoff||'To discuss'),'','Confirm capacity, pricing, rights, revisions, dates, acceptance and payment in writing with the studio. No private assets are attached.');
 return lines.join('\n');
}
