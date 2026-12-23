(() => {
  'use strict';
  const root = document.querySelector('[data-adult-play-totals]');
  if (!root || !['ascension','seven-gates'].includes(root.dataset.adultPlayTotals)) return;
  const key = 'lityfied.adult.' + root.dataset.adultPlayTotals + '.totals.v1';
  const checkbox = root.querySelector('input'), status = root.querySelector('[role=status]');
  const valid = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  function load() {
    try { const d = JSON.parse(localStorage.getItem(key)); if(d?.enabled===true) return {enabled:true, starts:valid(d.starts), saves:valid(d.saves)}; } catch {}
    return {enabled:false, starts:0, saves:0};
  }
  function display(d) {
    checkbox.checked=d.enabled;
    for(const metric of ['starts','saves']) root.querySelector('[data-total-'+metric+']').textContent=d.enabled?String(d[metric]):'—';
  }
  function write(d) {
    try {if(d.enabled) localStorage.setItem(key,JSON.stringify(d)); else localStorage.removeItem(key); return true;} catch {return false;}
  }
  function change(d,message) {
    const ok=write(d); display(ok?d:load()); status.textContent=ok?message:'Browser storage unavailable; totals could not be updated.';
  }
  checkbox.addEventListener('change',()=>change({enabled:checkbox.checked,starts:0,saves:0},checkbox.checked?'Private totals enabled.':'Private totals turned off and deleted.'));
  root.querySelector('button').addEventListener('click',()=>change({enabled:load().enabled,starts:0,saves:0},'Totals cleared. Game saves unchanged.'));
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null)display(load());});
  window.LityfiedAdultPlayTotals={record(metric){
    const d=load(); if(!d.enabled||!['starts','saves'].includes(metric))return;
    d[metric]=Math.min(Number.MAX_SAFE_INTEGER,d[metric]+1);
    if(write(d))display(d); else status.textContent='Totals could not be saved.';
  }};
  display(load());
})();
