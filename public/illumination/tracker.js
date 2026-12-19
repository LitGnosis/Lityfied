(() => {
  'use strict';
  const brandIsLityfied = ['lityfied.com','www.lityfied.com'].includes(location.hostname);
  const key = 'illumination.tracker.v1';
  const grid = document.getElementById('tracker-grid');
  const note = document.getElementById('tracker-note');
  const status = document.getElementById('tracker-status');
  const progress = document.querySelector('progress');
  const dates = Array.from({length:30}, (_,i) => i+1);
  let persist = true;
  let checked = new Set();
  document.getElementById('tracker-brand').textContent = brandIsLityfied ? 'Lityfied Studio' : 'Lit Gnosis';
  function read() {
    try {
      const raw = localStorage.getItem(key);
      const saved = raw && raw.length <= 100 ? JSON.parse(raw) : [];
      return new Set(Array.isArray(saved) ? saved.filter(i => Number.isInteger(i) && i >= 1 && i <= 30) : []);
    } catch {
      persist = false;
      return new Set();
    }
  }
  function save() {
    try { localStorage.setItem(key,JSON.stringify([...checked].sort((a,b)=>a-b))); }
    catch { persist = false; }
  }
  const buttons = dates.map(day => {
    const b = document.createElement('button'); b.type='button';
    b.addEventListener('click', () => {
      checked.has(day) ? checked.delete(day) : checked.add(day);
      if (persist) save();
      render();
    });
    grid.append(b);
    return b;
  });
  function render() {
    progress.value = checked.size;
    status.textContent = checked.size + ' of 30 days complete';
    if (!persist) note.textContent = 'Browser storage is unavailable. Changes last until you close or reload this page.';
    buttons.forEach((b,i) => {
      const yes = checked.has(i+1);
      b.textContent = (yes ? '✓ ' : '') + 'Day ' + (i+1);
      b.setAttribute('aria-label','Day ' + (i+1));
      b.setAttribute('aria-pressed',String(yes));
    });
  }
  checked = read();
  render();
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) { checked = read(); render(); }
  });
  if (brandIsLityfied) {
    const script = document.createElement('script');
    script.src = '/universe/scouter-progress.js';
    function passport() {
      const data = window.LityfiedScouter?.read();
      const p = document.getElementById('tracker-passport');
      const v = document.getElementById('tracker-passport-readout');
      if (!data?.available || !Number.isSafeInteger(data.score)) return;
      v.textContent = (data.milestone?.[1] || '') + ' · ' + data.score + ' XP on this device';
      p.hidden = false;
    }
    script.onload = passport;
    window.addEventListener('storage',e => { if (e.key === window.LityfiedScouter?.key || e.key === window.LityfiedScouter?.socialBonusKey || e.key === null) passport(); });
    document.head.append(script);
  }
})();

