// Browser-only, deterministic public lore search. No models, uploads, accounts,
// storage, telemetry or private manuscripts. Public source status is preserved.
const published='Published source';
const proposed='Proposed canon';
const source=(p)=>p;
const continuum=source('/universe/continuum.html');
const cosmic=source('/universe/cosmic-codex.html');
const franchise=source('/franchise-encyclopedia/');
const profile=slug=>'/franchise-encyclopedia/'+slug+'.html';
const record=(id,title,kind,status,summary,sourcePath,terms='')=>Object.freeze({id,title,kind,status,summary,source:sourcePath,terms});
export const LORE_RECORDS=Object.freeze([
 record('signal-origin','The Signal and the Static','Setting',published,'The fictional Prime Frequency represents clarity and agency. The Static and the Veil obscure how people interpret their choices; the L.I.T. Protocol helps them question the Veil.',franchise,'gnosis prime frequency architect protocol choice awaken protect evolve'),
 record('architect','The Architect','Character',published,'Founder of the L.I.T. Protocol. Records conflicting memories and their missing evidence rather than insisting one witness is correct. The Codex of Clarity maps disputed accounts.',profile('architect'),'codex clarity veil founder records witness'),
 record('vespera','Vespera','Character',published,'Boundary Weaver of the Outer Ring. Twin harmony blades reflect imposed signals; she can guard a passage but cannot dictate who its keeper invites.',profile('vespera'),'harmony harmonic blades outer ring gate weave consent'),
 record('cipher-9','Cipher-9','Character',published,'Keeper of the Reflection Guide. Traces a changed memory through its frames and preserves the original and altered accounts for comparison. The guide is not prophecy.',profile('cipher-9'),'cipher 9 reflection guide archivist memory archive evidence'),
 record('midas-zero','Midas-Zero','Character',published,'Sovereign Alchemist. Recognizes the overlooked usefulness of a communal key; the sovereign measure represents stewardship inside the fiction, not investment returns.',profile('midas-zero'),'midas zero alchemist communal key salvage engine wealth consciousness'),
 record('mirror-phantom','Mirror Phantom','Character',published,'Static Lord of validation. Its mirrors reward a pose with applause and hide the exit in the reflection, while the physical door stays put.',profile('mirror-phantom'),'static lord validation trial awakening gallery mirrors'),
 record('energy-leech','Energy Leech','Character',published,'Static Lord of coerced kindness. Adds an unspoken second obligation to an actual act of care; the trial separates the real promise from the extra claim.',profile('energy-leech'),'static lord coerced kindness trial protection extra obligation vespera'),
 record('scarcity-warden','Scarcity Warden','Character',published,'Static Lord of the dwindling clock. Uses a countdown and a supposed final offer to distract from another public route. Midas-Zero notices that route.',profile('scarcity-warden'),'static lord scarcity trial evolution countdown gate midas zero'),
 record('mara','Mara','Character',published,'The original Programming story identifies Mara as the passenger who discovers a signal commanding other passengers before the speaker announces it. She faces a choice about whether to replace the commands or restore others’ decisions.','/corporate/profiles/programming-episode-01.html','programming signal beneath signal citadel train passengers agency'),
 record('programming-e01','The Programming — The Signal Beneath the Signal','Story',published,'Previous viewing edition withdrawn for creative review. On the last train through the Citadel, Mara discovers a signal issuing commands before the public announcement. Her choice is between replacing those commands and restoring passengers’ own decisions. Episode 02 is described as in development, not released.','/corporate/profiles/programming-episode-01.html','mara citadel train signal command passengers choice programming episode one'),
 record('borrowed-door','The Borrowed Door','Screening',published,'Published animated micro-short. In Vesper Span, a door opens in exchange for a memory. A traveler weighs giving up a song to cross.','/universe/watch-borrowed-door.html','vesper span song memory traveler gate'),
 record('seventh-window','Vespera and the Seventh Window','Story',published,'Published Friday Lore 01. Six Outer Ring windows fail; Vespera, Cipher-9 and Midas-Zero investigate a repeating command and discover a real messenger in the rain.','/franchise-encyclopedia/vespera-and-the-seventh-window.html','friday lore outer ring seventh window messenger rain repetition harmony blades cipher-9 midas-zero'),
 record('first-signal','The First Signal','Story',published,'The public Continuum explorer identifies this as an original fictional chapter and archive mission; check the linked story for the precise events before writing a continuation.','/universe/chronicles.html','archive mission opening chapter'),
 record('lantern-signal','Lantern Signal: The Night the Beacons Went Dark','Screening',published,'The Continuum lists this public animated-short property. Its listing does not establish broadcaster readiness or available rights.','/corporate/profiles/lantern-signal.html','lantern signal property beacons ren'),
 record('age-sleep','Age of Sleep','Era',proposed,'Continuum v1.1: the Grid coordinates society, useful rules become automatic obligations, and Director Vane centralizes the Civic Signal Authority.',continuum,'grid director vane civic signal authority'),
 record('age-debt','Age of Invisible Debt','Era',proposed,'Continuum v1.1: the Ledger Guild commercializes approval and hidden obligations; Echoes accumulate around repeated unexamined choices.',continuum,'ledger guild echoes obligation'),
 record('unprogramming','Great Unprogramming','Era',proposed,'Continuum v1.1: Kaelen discovers Illumination Sight and the Archive releases disputed Transmissions. Elias, Nadia and Imani question their districts.',continuum,'kaelen archive transmissions elias nadia imani'),
 record('architect-era','Architect Era','Era',proposed,'Continuum v1.1: Jalen and the Lantern Collective establish the Citadel and Commons around voluntary cooperation; Sora relinquishes authority.',continuum,'jalen lantern collective citadel commons sora'),
 record('kaelen-vance','Kaelen Vance','Character',proposed,'Continuum v1.1 proposed details: former Grid signal technician, Illusion Breaker. Must distinguish evidence from suspicion; certainty can undermine his gift.',continuum+'#cast-kaelen-vance','illusion breaker illumination sight technician'),
 record('master-sora','Master Sora','Character',proposed,'Continuum v1.1 proposed details: mentor and keeper of the Brass Key, teaches inquiry and consent; aims to make his authority unnecessary.',continuum,'mentor brass key consent'),
 record('director-vane','Director Vane','Character',proposed,'Continuum v1.1 proposed details: Civic Signal administrator who confuses predictability with safety; control versus trust forms his conflict.',continuum+'#cast-director-vane','antagonist grid civic signal authority'),
 record('elias-vale','Elias Vale','Character',proposed,'Continuum v1.1 proposed details: Meridian worker who discovers the Unread Receipt.',continuum,'meridian unread receipt the programmed'),
 record('nadia','Nadia','Character',proposed,'Continuum v1.1 proposed details: Vesper caregiver who learns generosity without erasing her own needs.',continuum,'vesper caregiver nice martyr'),
 record('imani','Imani','Character',proposed,'Continuum v1.1 proposed details: Halcyon sound editor who questions her own interpretations.',continuum,'halcyon illusion breaker sound editor'),
 record('jalen','Jalen','Character',proposed,'Continuum v1.1 proposed details: designer of the Quiet Room, builds institutions that distribute power.',continuum,'illuminated architect quiet room lantern collective'),
 record('gnosis-flame','Gnosis Flame','Fictional rule',proposed,'The Gnosis Flame represents agency and potential inside the story; it is not a measured physical or biological energy.',continuum,'flame agency metaphor ability consent'),
 record('illumination-sight','Illumination Sight','Fictional rule',proposed,'Reveals fictional tethers and hidden choices. The public reference distinguishes this from real-world claims about manifestation.',continuum,'kaelen vance powers tethers attention'),
 record('sovereignty-domain','Sovereignty Domain','Fictional rule',proposed,'A fictional zone that protects voluntary choice, not a promise of control over other people or physical safety.',continuum,'boundaries agency consent'),
 record('observer-gate','Observer Gate','Fictional rule',proposed,'A fictional branching decision mechanism, not evidence that thought creates external reality.',continuum,'branch choice quantum fictional'),
 record('sovereignty-standard','The Sovereignty Standard','Fictional rule',proposed,'Limits guide one’s own actions; boundaries do not control other people or the universe.',continuum,'boundaries immutable laws agency'),
 record('illusions-principle','The Illusion Principle','Fictional rule',proposed,'Beliefs may shape decisions but do not determine every outcome.',continuum,'beliefs laws decisions'),
 record('expensive-niceness','Law of Expensive Niceness','Fictional rule',proposed,'Unexamined people-pleasing can cost resources and energy. Poverty has many structural and individual causes.',continuum,'obligations laws scarcity'),
 record('first-flame','The First Flame','Setting',proposed,'Cosmic Codex v1.2 proposed origin myth: guardians may offer light, not compel belief.',cosmic,'pre-grid origin consent'),
 record('ancient-archive','The Ancient Archive','Setting',proposed,'Cosmic Codex v1.2 proposed realm: the Eternal Codex preserves rival accounts; the Brass Key opens records with permission, not minds.',cosmic,'memory eternal codex brass key records'),
 record('construct','The Construct','Setting',proposed,'Cosmic Codex v1.2 proposed realm: Matrix Grid and Ledger District; factions exploit fear and scarcity, and infrastructure can be repaired.',cosmic,'grid ledger district civic signal authority'),
 record('veil','The Veil','Setting',proposed,'Cosmic Codex v1.2 proposed adult setting: attachment, consent, power and accountability. No supernatural dominance is promised.',cosmic,'after dark sanctum consent'),
 record('citadel','Sovereignty Citadel','Setting',proposed,'Cosmic Codex v1.2 proposed Architect Era sanctuary, organized by Jalen and the Lantern Collective. Its authorities can be questioned.',cosmic,'architect era lantern collective jalen'),
 record('infinite-continuum','The Infinite Continuum','Setting',proposed,'Cosmic Codex v1.2 proposed future generations may disagree with founders while preserving freedom to choose.',cosmic,'future generations choice'),
 record('guilt-harvesters','Guilt Harvesters','Faction',proposed,'Cosmic Codex v1.2 proposed extremist branch of the Ledger Guild; its fictional magic weakens when commitments are transparent and voluntary.',cosmic,'ledger guild gratitude debt voluntary'),
 record('scarcity-syndicate','Scarcity Syndicate','Faction',proposed,'Cosmic Codex v1.2 proposed coalition hoarding fictional resource access. This is not a claim about the cause of real poverty.',cosmic,'resource access certainty'),
 record('illusion-weavers','Illusion Weavers','Faction',proposed,'Cosmic Codex v1.2 proposed splinter of Civic Signal Authority. Their edited records lose influence when sources and corrections become accessible.',cosmic,'civic signal authority records corrections'),
 record('architect-order','Order of Illuminated Architects','Faction',proposed,'Cosmic Codex v1.2 proposed voluntary network descended from the Lantern Collective; distributes authority and invites scrutiny.',cosmic,'lantern collective authority scrutiny')
]);
const normalize=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const tokens=v=>normalize(v).split(/\s+/).filter(Boolean);
export function searchLore(query='',status='',kind=''){
 const qs=tokens(query);
 return LORE_RECORDS.filter(r=>(!status||r.status===status)&&(!kind||r.kind===kind)).map(r=>{
  const title=normalize(r.title), hay=normalize([r.title,r.kind,r.status,r.summary,r.terms].join(' '));
  return {r,score:qs.every(t=>hay.includes(t))?qs.reduce((n,t)=>n+(title.includes(t)?5:1),0):-1};
 }).filter(x=>x.score>=0).sort((a,b)=>b.score-a.score||(a.r.status===b.r.status?0:a.r.status===published?-1:1)).map(x=>x.r);
}
export function continuityReview({draft='',selected=[],checks={}}={}){
 const note=String(draft).slice(0,6000), norm=' '+normalize(note)+' ';
 const explicit=new Set(selected.filter(x=>typeof x==='string'));
 const refs=LORE_RECORDS.filter(r=>explicit.has(r.id)||normalize(r.title).length>=4&&norm.includes(' '+normalize(r.title)+' '));
 const messages=[];
 if(refs.some(r=>r.status===proposed))messages.push('Proposed-canon references present. Confirm them with the owner before treating them as established story continuity.');
 if(checks.agency!=='pass')messages.push('Review the public agency principle: fictional abilities should reveal options or guard choices, not compel another person’s beliefs or choices.');
 if(checks.timeline!=='pass')messages.push('Verify era and character continuity against the selected sources; do not infer that two similarly named characters or settings are the same.');
 if(checks.clearance!=='pass')messages.push('Public viewing or lore is not proof that a new commercial adaptation or delivery is cleared. Review rights independently.');
 if(checks.family!=='pass')messages.push('Keep the adult workspace and the separate family experience isolated; no family crossover is assumed.');
 if(!refs.length)messages.push('No indexed title/name was matched. Select relevant source records manually; absence is not a continuity finding.');
 return {refs,messages,note};
}
function el(tag,text='',attrs={}){
 const e=document.createElement(tag);if(text)e.textContent=text;
 for(const [k,v] of Object.entries(attrs)){if(k==='class')e.className=v;else e.setAttribute(k,v);}
 return e;
}
export function initLore(root){
 if(!root||root.dataset.loreInitialized==='true')return;
 root.dataset.loreInitialized='true';
 const chosen=new Set();
 const h=el('h2','Lore & continuity workspace'),intro=el('p','Search the current public source index and assemble an editable continuity brief. This is deterministic text search, not an AI model or embedding service. Draft notes stay in this page unless you download them. Published source means publicly documented, not commercial rights clearance.');
 const search=el('input','',{type:'search',placeholder:'e.g. Cipher-9, Outer Ring, Mara',maxlength:'160','aria-label':'Search public lore'});
 const status=el('select','',{'aria-label':'Filter source status'}),kind=el('select','',{'aria-label':'Filter source category'});
 for(const v of ['',published,proposed])status.append(el('option',v||'All source statuses',{value:v}));
 for(const v of ['',...new Set(LORE_RECORDS.map(x=>x.kind))])kind.append(el('option',v||'All categories',{value:v}));
 const reset=el('button','Clear search',{type:'button'}), controls=el('div'), results=el('div'), count=el('p','',{role:'status','aria-live':'polite'}), selection=el('p','',{role:'status','aria-live':'polite'});
 controls.append(search,status,kind,reset);
 const draft=el('textarea','',{rows:'6',maxlength:'6000',placeholder:'Optional draft scene or continuity notes','aria-label':'Draft scene or continuity notes'});
 const selectedSources=el('ul');
 const review=el('button','Review continuity',{type:'button'}),exportButton=el('button','Download continuity brief',{type:'button'});
 const checklist=el('fieldset');checklist.append(el('legend','Manual review checklist (not automatic clearance)'));
 const checks={};
 for(const [key,label] of [['agency','Scene preserves voluntary agency'],['timeline','Timeline and character identity verified against sources'],['clearance','Separate rights and release review completed'],['family','Family and adult continuity remain separate']]){
  const wrap=el('label'),control=el('select','',{'aria-label':label});
  [['unset','Not reviewed'],['pass','Reviewed locally'],['fix','Needs revision']].forEach(([value,t])=>control.append(el('option',t,{value})));
  wrap.append(el('span',label+' '),control);checklist.append(wrap,el('br'));checks[key]=control;
 }
 const output=el('div','',{'aria-live':'polite'});
 const current=()=>continuityReview({draft:draft.value,selected:[...chosen],checks:Object.fromEntries(Object.entries(checks).map(([k,v])=>[k,v.value]))});
 function renderSelected(){
  selectedSources.replaceChildren(...LORE_RECORDS.filter(r=>chosen.has(r.id)).map(r=>{
   const li=el('li'),btn=el('button','Remove '+r.title,{type:'button'});btn.onclick=()=>{chosen.delete(r.id);render();};li.append(el('strong',r.title+' · '+r.status+' '),btn);return li;
  }));
  selection.textContent=chosen.size+' referenced source'+(chosen.size===1?'':'s')+' selected.';
 }
 function render(){
  const found=searchLore(search.value,status.value,kind.value);
  count.textContent=found.length+' public source record'+(found.length===1?'':'s')+' found.';
  results.replaceChildren(...found.map(r=>{
   const card=el('article','',{class:'lore-result'});
   const link=el('a','Open public source',{href:r.source}),b=el('button',chosen.has(r.id)?'Remove from brief':'Include in brief',{type:'button','aria-pressed':String(chosen.has(r.id)),'aria-label':(chosen.has(r.id)?'Remove ':'Include ')+r.title});
   b.onclick=()=>{chosen.has(r.id)?chosen.delete(r.id):chosen.add(r.id);render();};card.append(el('h3',r.title),el('p',r.kind+' · '+r.status),el('p',r.summary),link,el('span',' '),b);return card;
  }));
  if(!found.length)results.append(el('p','No matching indexed source. Try a shorter title or a different category.'));
  renderSelected();
 }
 function displayReview(){
  const result=current();
  output.replaceChildren(el('h3','Continuity review'),el('p','Matched or explicitly selected source records: '+result.refs.length));
  const refs=el('ul');
  result.refs.forEach(r=>{const li=el('li');li.append(el('a',r.title,{href:r.source}),el('span',' · '+r.status));refs.append(li)});
  output.append(refs);
  const list=el('ul');result.messages.forEach(m=>list.append(el('li',m)));
  output.append(list,el('p','Checklist and name matches are planning aids, not an automated continuity verdict.'));
  return result;
 }
 search.addEventListener('input',render);status.addEventListener('change',render);kind.addEventListener('change',render);
 reset.onclick=()=>{search.value=status.value=kind.value='';render();search.focus()};
 review.onclick=displayReview;
 exportButton.onclick=()=>{
  const result=displayReview();
  const lines=['# Lityfied continuity brief','Public-source planning draft. No private source material included automatically.','## Draft notes',result.note||'(No draft notes)','## Source references',...result.refs.map(r=>'- '+r.title+' ('+r.status+'): https://lityfied.com'+r.source+' — '+r.summary),'## Manual review',...Object.entries(checks).map(([k,v])=>'- '+k+': '+v.options[v.selectedIndex].textContent),'## Review reminders',...result.messages.map(m=>'- '+m),'','No commercial clearance or final approval implied.'];
  const blob=new Blob([lines.join('\n')+'\n'],{type:'text/markdown;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a','',{href:url,download:'lityfied-continuity-brief.md'});
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
 };
 root.replaceChildren(h,intro,controls,count,results,el('h3','Selected references'),selection,selectedSources,el('h3','Draft continuity notes'),draft,checklist,review,exportButton,output);
 render();
}
