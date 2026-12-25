// Local-only deterministic proposal planner. No provider, billing, identity,
// storage, or network integration. This is a worksheet, not a contractual quote.
const packages = Object.freeze({
  skit: Object.freeze({ label: 'Viral Skit / Ad', cents: 29700, service: '$297 Viral Skit / Ad', format: '15–30 second edited video; vertical 9:16 master with captions', revisions: 'One concept and one revision round', deliverables: 'Edited short and captions; narration or audio subject to approval.' }),
  anime: Object.freeze({ label: 'Anime / 3D Commercial', cents: 79700, service: '$797 Anime / 3D Commercial', format: '30–60 second edited video; 16:9 and 9:16 exports with captions', revisions: 'Two revision rounds', deliverables: 'Storyboard and original visual direction; edited master and captions.' }),
  brand: Object.freeze({ label: 'Brand Lore Suite', cents: 149700, service: '$1,497 Brand Lore Suite', format: '60–90 second hero video, three 15-second cutdowns; vertical and horizontal hero exports', revisions: 'Two revision rounds', deliverables: 'Character and brand lore guide; storyboard, captions, edited masters and one billboard concept mockup.' }),
  custom: Object.freeze({ label: 'Custom production / licensing', cents: null, service: 'Custom production or licensing', format: 'Requested format subject to written scope', revisions: 'Revision limits must be agreed', deliverables: 'Deliverables to be agreed in a separate written scope.' })
});
export const COMMERCIAL_PACKAGES = packages;
const industryNames = ['Musicians / record labels','Publishing / author','Real estate / property','Restaurant / hospitality','Hotels / resorts','Fashion / luxury','Athletes / sports','School / education','Technology / professional services','Automotive','Tourism','Advertising agencies','Corporate training','Gaming','Filmmakers','Personal brands','Small businesses','International companies','Retail / product','Other'];
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0,max) : '');
const dollars = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const MAX_CENTS=100000000;
function parseDollars(value) {
  if (typeof value !== 'string' || !/^\d{1,7}(?:\.\d{1,2})?$/.test(value.trim())) throw new Error('Enter a positive USD amount, using at most two decimal places.');
  const [whole, decimal=''] = value.trim().split('.');
  const cents = Number(whole)*100 + Number(decimal.padEnd(2,'0'));
  if (!Number.isSafeInteger(cents)||cents<=0||cents>MAX_CENTS) throw new Error('Planning amounts must be between $0.01 and $1,000,000.00.');
  return cents;
}
// This is a local planning calculation, not payment terms. Remainder allocation
// preserves exact cents, including for awkward custom budgets.
export function splitMilestones(totalCents) {
  if(!Number.isInteger(totalCents)||totalCents<=0||totalCents>MAX_CENTS) throw new Error('Invalid planning total.');
  const deposit=Math.ceil(totalCents/2);
  return [
    {stage:'Written approval and funding',proposedAmountCents:deposit,condition:'Confirm capacity, written scope, rights, tax, and deposit invoice separately.'},
    {stage:'Approved delivery',proposedAmountCents:totalCents-deposit,condition:'Confirm acceptance criteria and agreed balance before delivery.'}
  ];
}
export function buildCommercialPlan(raw, createdAt = new Date().toISOString()) {
  const pack=packages[raw.package];
  if (!Object.hasOwn(packages,raw.package)||!pack) throw new Error('Choose a recognized package.');
  const project=text(raw.project,120), audience=text(raw.audience,360), region=text(raw.region,120), targetDate=text(raw.targetDate,10), materials=text(raw.materials,360);
  const industry=industryNames.includes(raw.industry)?raw.industry:'Other';
  if(!project||!audience) throw new Error('Enter a project label and campaign goal.');
  if(targetDate && (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)||Number.isNaN(Date.parse(targetDate))||new Date(targetDate).toISOString().slice(0,10)!==targetDate)) throw new Error('Enter a valid desired date.');
  const total=pack.cents ?? (text(raw.customBudget,20)?parseDollars(raw.customBudget):null);
  const rightsStatus=raw.rights==='review'?'Materials identified; permission still requires written verification.':'Rights not yet verified. Do not authorize production.';
  const milestones=total===null?[]:splitMilestones(total);
  const estimate=total===null?'Quote required; budget not yet estimated.':`${dollars(total)} USD planning estimate, excluding unconfirmed tax, third-party licensing, localization, travel or additional scope.`;
  const brief={schema:'lityfied-commercial-brief/v1',createdAt,fields:{intent:'Proposal request',service:pack.service,industry,project,audience,format:pack.format,targetDate,budget:estimate,region,materials:[materials,rightsStatus].filter(Boolean).join('\n')}};
  const checklist=[
    'Confirm creative brief, deliverables, revision limits, timeline and approval responsibilities.',
    'Verify capacity, rights and actual production costs; review every third-party asset.',
    'Agree written scope, permitted usage, taxes and payment terms before any invoice or production.',
    'Review draft against approved scope; document approved revisions.',
    'Verify deliverables, captions, license and final acceptance before handoff.'
  ];
  return {schema:'lityfied-commercial-plan/v1',createdAt,planningOnly:true,quoteStatus:'Not a quote, order, payment approval or license',project,packageId:raw.package,packageLabel:pack.label,brief,deliverables:pack.deliverables,revisionAssumption:pack.revisions,rightsStatus,requestedScope:text(raw.scope,360),estimate,totalEstimateCents:total,milestones,checklist};
}
export function formatCommercialPlan(plan) {
  return [
    'LITYFIED STUDIO | COMMERCIAL PROJECT PLAN', 'LOCAL PLANNING DRAFT — NOT A BINDING QUOTE, INVOICE, ORDER OR LICENSE',
    `Project: ${plan.project}`, `Service: ${plan.packageLabel}`, `Sector: ${plan.brief.fields.industry}`, `Audience and goal: ${plan.brief.fields.audience}`,
    `Requested region / language: ${plan.brief.fields.region||'Not specified'}`, `Desired date: ${plan.brief.fields.targetDate||'Not specified; no date promised'}`,
    `Format: ${plan.brief.fields.format}`, `Deliverables: ${plan.deliverables}`, `Revision assumptions: ${plan.revisionAssumption}`,
    `Additional requested scope: ${plan.requestedScope||'None specified'}`, `Materials: ${plan.brief.fields.materials}`, `Estimate: ${plan.estimate}`,
    '\nProposed planning milestones (not charges):', ...(plan.milestones.length?plan.milestones.map(m=>`• ${m.stage}: ${dollars(m.proposedAmountCents)} USD. ${m.condition}`):['• Actual pricing and milestones must be confirmed in writing.']),
    '\nRelease checklist:',...plan.checklist.map(s=>`□ ${s}`),'\nNothing has been sent, billed or accepted. Review a written quote with the studio separately: contact@lityfied.com.'
  ].join('\n');
}
function createEl(tag, props={}, child) {
  const el=document.createElement(tag);
  Object.entries(props).forEach(([k,v])=>{if(k==='className')el.className=v;else if(k==='textContent')el.textContent=v;else if(k==='data')Object.entries(v).forEach(([key,value])=>el.dataset[key]=value);else if(k in el)el[k]=v;else el.setAttribute(k,v);});
  if(child)el.append(child);return el;
}
export function initCommercial(root) {
  if(!root||typeof root.append!=='function')return null;
  const pane=createEl('section',{className:'commercial-planner',data:{tool:'commercial-planner'}});
  const title=createEl('h2',{textContent:'Commercial proposal & milestone planner'});
  const description=createEl('p',{textContent:'Turn a non-sensitive project idea into a deterministic planning draft, with estimated funding milestones and a downloadable brief. Nothing is sent, saved by Lityfied, billed, approved or licensed.'});
  const form=createEl('form',{className:'commercial-plan-form',noValidate:true});
  const fields={};
  const field=(name,label,tag,props={},options=[])=>{
    const id='commercial-plan-'+name;
    const wrapper=createEl('div',{className:'commercial-plan-field'});
    const lab=createEl('label',{htmlFor:id,textContent:label});
    const el=createEl(tag,{...props,id,name});
    options.forEach(([value,label])=>el.append(createEl('option',{value,textContent:label})));
    fields[name]=el;wrapper.append(lab,el);form.append(wrapper);return el;
  };
  field('project','Project label (no customer personal information)','input',{type:'text',maxLength:120,autocomplete:'off',required:true});
  field('package','Existing package or custom quote','select',{},Object.entries(packages).map(([id,p])=>[id,p.label+(p.cents===null?' — quote required':` — ${dollars(p.cents)} planning reference`)]));
  const customBudget=field('customBudget','Optional custom scope budget (USD; not a quote)','input',{type:'text',inputMode:'decimal',maxLength:20,autocomplete:'off',disabled:true});
  field('industry','Sector','select',{},industryNames.map(x=>[x,x]));
  field('audience','Audience and campaign goal','textarea',{maxLength:360,rows:3,required:true});
  field('region','Requested region and language versions','input',{type:'text',maxLength:120,autocomplete:'off'});
  field('targetDate','Desired delivery date (not guaranteed)','input',{type:'date',max:'9999-12-31'});
  field('scope','Other requested scope (subject to review)','textarea',{maxLength:360,rows:3});
  field('materials','Describe materials only; do not disclose private files or data','textarea',{maxLength:360,rows:3});
  field('rights','Material clearance review status','select',{},[['unknown','Not verified / no materials identified'],['review','Materials identified for review; no clearance assumed']]);
  const generate=createEl('button',{type:'submit',textContent:'Build local proposal plan'});
  const clear=createEl('button',{type:'button',textContent:'Clear worksheet'});
  form.append(generate,clear);
  const feedback=createEl('p',{role:'status',textContent:'Enter a project label and goal to begin.'});
  const output=createEl('textarea',{id:'commercial-plan-output',readOnly:true,rows:14,ariaLabel:'Proposal planning draft',className:'commercial-plan-output'});
  const actions=createEl('div',{className:'commercial-plan-actions'});
  const button=(label)=>createEl('button',{type:'button',disabled:true,textContent:label});
  const copy=button('Copy plan'), download=button('Download plan JSON'), brief=button('Download compatible brief JSON'), txt=button('Download plan text');
  actions.append(copy,download,brief,txt);
  pane.append(title,description,form,feedback,output,actions,createEl('p',{textContent:'This planner uses existing package scope and prices as references only. Custom terms, billing and delivery require separate written approval. Downloads are stored only where you choose to save them.'}));
  root.append(pane);
  let plan=null;
  const invalidate=()=>{plan=null;output.value='';[copy,download,brief,txt].forEach(b=>b.disabled=true);};
  const syncPackage=()=>{const custom=fields.package.value==='custom';customBudget.disabled=!custom;customBudget.parentElement.hidden=!custom;};
  const onInput=()=>{invalidate();syncPackage();feedback.textContent='Changed worksheet. Build a fresh plan to export or copy.';};
  form.addEventListener('input',onInput);form.addEventListener('change',onInput);
  syncPackage();
  form.addEventListener('submit',event=>{
    event.preventDefault();invalidate();
    try {plan=buildCommercialPlan(Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])));output.value=formatCommercialPlan(plan);[copy,download,brief,txt].forEach(b=>b.disabled=false);feedback.textContent='Local plan ready. Nothing has been sent or committed.';} catch(error){feedback.textContent=error.message;}
  });
  clear.addEventListener('click',()=>{form.reset();invalidate();syncPackage();feedback.textContent='Worksheet cleared. Nothing was saved.';fields.project.focus();});
  copy.addEventListener('click',async()=>{if(!plan)return;try{await navigator.clipboard.writeText(output.value);feedback.textContent='Copied to clipboard; nothing sent.';}catch{output.focus();output.select();feedback.textContent='Plan selected. Use your browser’s Copy command.';}});
  const save=(data,type,filename)=>{if(!plan)return;const url=URL.createObjectURL(new Blob([data],{type}));const link=createEl('a',{href:url,download:filename});pane.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);feedback.textContent='Download prepared on this device. Nothing sent or charged.';};
  download.addEventListener('click',()=>plan&&save(JSON.stringify(plan,null,2)+'\n','application/json','lityfied-commercial-plan.json'));
  brief.addEventListener('click',()=>plan&&save(JSON.stringify(plan.brief,null,2)+'\n','application/json','lityfied-project-brief.json'));
  txt.addEventListener('click',()=>plan&&save(output.value+'\n','text/plain','lityfied-commercial-plan.txt'));
  return pane;
}
