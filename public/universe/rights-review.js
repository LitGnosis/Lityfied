(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const ids = ['review-builder','review-fields','review-title','review-add','review-selected','review-media','review-territory','review-language','review-term','review-scope','review-budget','review-use','review-build','review-clear','review-result','review-preview','review-email','review-download','review-copy','review-status'];
  const [heading, fields, selector, add, selectedList, media, territory, language, term, scope, budget, usage, build, clear, result, preview, email, download, copy, status] = ids.map(byId);
  if (ids.some(id => !byId(id))) return;
  const stageLabels = Object.freeze({
    public: 'Public listing; commercial rights, deliverables and territory not cleared by this listing.',
    beta: 'Playable beta; delivery, rights and platform requirements require review.',
    development: 'Development concept only; not an available finished production.',
    proposal: 'Custom proposal only; scope, quote and feasibility require review.'
  });
  const stageNames = Object.freeze({ public:'Public listing', beta:'Playable beta', development:'Development only', proposal:'By proposal' });
  const properties = Array.from(document.querySelectorAll('#catalog-cards [data-catalog-category][data-catalog-stage]')).flatMap((card, index) => {
    const title = card.querySelector('h3')?.textContent.trim();
    const stage = card.dataset.catalogStage;
    if (!title || !Object.hasOwn(stageLabels, stage)) return [];
    return [{id: String(index), card, title, stage}];
  });
  if (!properties.length) return;
  const chosen = new Map();
  const maxTitles = 5;
  const required = [media, territory, language, term, scope];
  const controls = [...required, budget, usage];
  const clean = input => input.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  const feedback = message => { status.textContent = message; };
  let activeBrief = '';
  function invalidate(message='') {
    activeBrief = '';
    result.hidden = true;
    preview.value = '';
    email.removeAttribute('href');
    if (message) feedback(message);
  }
  function renderChosen() {
    selectedList.replaceChildren();
    if (!chosen.size) {
      const item=document.createElement('li');
      item.textContent='No properties selected yet.';
      selectedList.append(item);
      return;
    }
    for (const property of chosen.values()) {
      const item=document.createElement('li');
      const text=document.createElement('span');
      text.textContent=property.title + ' — ' + stageNames[property.stage];
      const remove=document.createElement('button');
      remove.type='button';
      remove.className='button review-small';
      remove.textContent='Remove';
      remove.setAttribute('aria-label','Remove ' + property.title);
      remove.addEventListener('click', () => {
        chosen.delete(property.id);
        renderChosen();
        invalidate('Removed ' + property.title + '. Build a new brief after edits.');
        selector.focus();
      });
      item.append(text,remove);
      selectedList.append(item);
    }
  }
  function choose(property,fromCard=false) {
    if (!property) { feedback('Choose a property from the catalog.'); selector.focus(); return; }
    if (chosen.has(property.id)) feedback(property.title + ' is already in your brief.');
    else if (chosen.size >= maxTitles) feedback('Choose up to five properties per brief. Remove a property to add another.');
    else {
      chosen.set(property.id,property);
      renderChosen();
      invalidate('Added ' + property.title + '.');
    }
    selector.value='';
    if (fromCard) heading.focus();
  }
  for (const property of properties) {
    const option=document.createElement('option');
    option.value=property.id;
    option.textContent=property.title+' — '+stageNames[property.stage];
    selector.append(option);
    const action=document.createElement('button');
    action.type='button';
    action.className='button review-small';
    action.textContent='Add to review brief';
    action.setAttribute('aria-label','Add '+property.title+' to review brief');
    action.addEventListener('click',()=>choose(property,true));
    const wrap=document.createElement('p');
    wrap.className='review-catalog-action';
    wrap.append(action);
    property.card.append(wrap);
  }
  add.addEventListener('click',()=>choose(properties.find(p=>p.id===selector.value)));
  for (const control of controls) {
    control.addEventListener('input',()=>{
      control.removeAttribute('aria-invalid');
      if (activeBrief) invalidate('Details changed. Build a new brief before downloading or opening an email draft.');
    });
    control.addEventListener('change',()=>{
      control.removeAttribute('aria-invalid');
      if (activeBrief) invalidate('Details changed. Build a new brief before downloading or opening an email draft.');
    });
  }
  build.addEventListener('click',()=>{
    invalidate();
    required.forEach(control=>control.removeAttribute('aria-invalid'));
    if (!chosen.size) { feedback('Add at least one property before building the brief.'); selector.focus(); return; }
    const missing=required.find(control=>!clean(control.value));
    if (missing) {
      missing.setAttribute('aria-invalid','true');
      feedback('Complete the highlighted required field before building your brief.');
      missing.focus();
      return;
    }
    const titleLines=Array.from(chosen.values(),property=>'- '+property.title+' ['+stageLabels[property.stage]+']');
    activeBrief=[
      'LITYFIED STUDIO | NONBINDING PROPERTY REVIEW BRIEF',
      'For adult professional representatives. Prepared for discussion only.',
      '',
      'SELECTED PROPERTIES',
      ...titleLines,
      '',
      'Media / format: '+clean(media.value),
      'Territory (requested): '+clean(territory.value),
      'Language(s) (requested): '+clean(language.value),
      'Term (requested): '+clean(term.value),
      'Scope / exclusivity (requested): '+clean(scope.value),
      'Budget (optional, nonbinding; not an agreed price): '+(clean(budget.value)||'Not specified'),
      'Intended use / platform / delivery needs: '+(clean(usage.value)||'To discuss'),
      '',
      'Organization and website: [add if appropriate in your email]',
      'No rights, prices, window, exclusivity, credits or availability are approved or reserved by this brief. Development concepts and beta releases require separate feasibility review. Any license or delivery requires owner-approved written terms and documented title-level clearance.',
      'Please do not add payment information, confidential files, full media masters, or children’s information to the initial inquiry.',
      '',
      'Public review: https://lityfied.com/rights',
      'Contact: hello@litgnosis.com (CC: litgnosisllc@gmail.com)'
    ].join('\n');
    preview.value=activeBrief;
    const subject=encodeURIComponent('Lityfied title review | '+chosen.size+' propert'+(chosen.size===1?'y':'ies'));
    email.setAttribute('href','mailto:hello@litgnosis.com?cc=litgnosisllc%40gmail.com&subject='+subject+'&body='+encodeURIComponent(activeBrief));
    result.hidden=false;
    feedback('Review brief is ready. Download, copy or open the email draft yourself. Nothing has been sent.');
    preview.focus();
  });
  clear.addEventListener('click',()=>{
    chosen.clear();renderChosen();
    selector.value='';
    for (const control of controls) {control.value='';control.removeAttribute('aria-invalid');}
    invalidate('Review builder cleared. No information was saved or sent.');
    selector.focus();
  });
  download.addEventListener('click',()=>{
    if (!activeBrief) return;
    let objectUrl;
    try {
      objectUrl=URL.createObjectURL(new Blob([activeBrief+'\n'], {type:'text/plain;charset=utf-8'}));
      const link=document.createElement('a');
      link.href=objectUrl;link.download='lityfied-property-review-brief.txt';
      document.body.append(link);link.click();link.remove();
      feedback('Download requested. The brief stays with you; nothing has been sent.');
    } catch {
      feedback('Download could not start. Select the visible brief to copy it manually.');
    } finally {
      if (objectUrl) setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);
    }
  });
  if (!navigator.clipboard?.writeText) copy.hidden=true;
  else copy.addEventListener('click',async()=>{
    if (!activeBrief) return;
    try { await navigator.clipboard.writeText(activeBrief); feedback('Brief copied. Nothing has been sent.'); }
    catch { preview.focus(); preview.select(); feedback('Automatic copy was unavailable. Select and copy the visible brief manually.'); }
  });
  renderChosen();
  fields.hidden=false;
})();
