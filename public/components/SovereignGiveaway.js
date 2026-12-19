(() => {
  'use strict';
  const key='lityfied.sovereignArtifact.checklist.v1';
  const url='https://lityfied.com/sovereign-artifact-preview.html';
  const list=document.getElementById('artifact-steps');
  if (!list) return;
  const fields=Array.from(list.querySelectorAll('input[data-step]'));
  const status=document.getElementById('artifact-status');
  const reset=document.getElementById('artifact-reset');
  const share=document.getElementById('artifact-share');
  const copy=document.getElementById('artifact-copy');
  const shareStatus=document.getElementById('artifact-share-status');
  const input=document.getElementById('artifact-url');
  let available=true;
  try {
    const saved=JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(saved)) for(const field of fields) field.checked=saved.includes(field.dataset.step);
  } catch { available=false; }
  const update=()=> {
    const checked=fields.filter(f=>f.checked);
    if (available) try { localStorage.setItem(key, JSON.stringify(checked.map(f=>f.dataset.step))); } catch { available=false; }
    status.textContent=checked.length+' of '+fields.length+' checklist steps marked. '+(available?'Saved only on this browser.':'Not saved after you leave this page.')+' Not giveaway entries.';
  };
  list.addEventListener('change', update);
  reset.addEventListener('click',()=>{
    for (const field of fields) field.checked=false;
    update();
    fields[0]?.focus();
  });
  copy.addEventListener('click',async()=>{
    try{
      if (!navigator.clipboard?.writeText) throw Error('clipboard unavailable');
      await navigator.clipboard.writeText(url);
      shareStatus.textContent='Copied the plain link.';
    }catch{
      input.focus();input.select();
      shareStatus.textContent='The link is selected for you to copy.';
    }
  });
  share.addEventListener('click',async()=>{
    try{await navigator.share({title:'Sovereign Artifact preview',url});}
    catch (error) {if(error?.name!=='AbortError') shareStatus.textContent='Use Copy link instead.';}
  });
  update();
  list.hidden=false;
  reset.hidden=false;
  copy.hidden=false;
  share.hidden=typeof navigator.share!=='function';
})();
