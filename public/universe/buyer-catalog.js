(() => {
  'use strict';
  const controls = document.getElementById('catalog-filters');
  const grid = document.getElementById('catalog-cards');
  const search = document.getElementById('catalog-search');
  const category = document.getElementById('catalog-category');
  const stage = document.getElementById('catalog-stage');
  const reset = document.getElementById('catalog-reset');
  const count = document.getElementById('catalog-count');
  const empty = document.getElementById('catalog-empty');
  if (![controls, grid, search, category, stage, reset, count, empty].every(Boolean)) return;
  const normalize = input => input.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase().trim();
  const cards = Array.from(grid.querySelectorAll('[data-catalog-category][data-catalog-stage]'), card => ({
    card, category: card.dataset.catalogCategory, stage: card.dataset.catalogStage, text: normalize(card.textContent)
  }));
  if (!cards.length) return;
  function apply() {
    const terms = normalize(search.value).split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const item of cards) {
      const show = (!category.value || item.category === category.value) &&
        (!stage.value || item.stage === stage.value) &&
        terms.every(term => item.text.includes(term));
      item.card.hidden = !show;
      if (show) visible++;
    }
    count.textContent = `${visible} of ${cards.length} properties`;
    empty.hidden = visible !== 0;
  }
  search.addEventListener('input', apply);
  category.addEventListener('change', apply);
  stage.addEventListener('change', apply);
  reset.addEventListener('click', () => {
    search.value = category.value = stage.value = '';
    apply();
    search.focus();
  });
  controls.hidden = false;
  apply();
})();
