(() => {
  'use strict';
  const q = document.getElementById('q'), category = document.getElementById('category');
  const controls = document.getElementById('search-controls'), reset = document.getElementById('reset');
  const count = document.getElementById('count'), empty = document.getElementById('empty');
  const normalize = value => String(value).normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  const cards = [...document.querySelectorAll('#results [data-category]')].map(card => ({card, category:card.dataset.category, words:normalize(card.textContent)}));
  if (!q || !category || !controls || !reset || !count || !empty || !cards.length) return;
  const apply = () => {
    const terms = normalize(q.value).split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const item of cards) {
      const visible = (!category.value || item.category === category.value) && terms.every(term => item.words.includes(term));
      item.card.hidden = !visible;
      if (visible) matches++;
    }
    count.textContent = matches + ' of ' + cards.length + ' public destinations';
    empty.hidden = matches !== 0;
  };
  q.addEventListener('input', apply); category.addEventListener('change', apply);
  reset.addEventListener('click', () => {q.value='';category.value='';apply();q.focus();});
  controls.hidden=false; apply();
})();
