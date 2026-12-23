(() => {
  'use strict';
  const explorer = document.getElementById('codex-explorer');
  if (!explorer) return;
  const controls = explorer.querySelector('#codex-explorer-controls');
  const search = explorer.querySelector('#codex-explorer-search');
  const format = explorer.querySelector('#codex-explorer-format');
  const era = explorer.querySelector('#codex-explorer-era');
  const reset = explorer.querySelector('#codex-explorer-reset');
  const result = explorer.querySelector('#codex-explorer-status');
  const empty = explorer.querySelector('#codex-explorer-empty');
  const cards = Array.from(explorer.querySelectorAll('[data-explorer-kind]'));
  const normalize = value => value.toLocaleLowerCase().trim();
  const render = () => {
    const words = normalize(search.value).split(/\s+/).filter(Boolean);
    let count = 0;
    for (const card of cards) {
      const text = normalize([card.textContent, card.dataset.explorerTerms, card.dataset.explorerEra].join(' '));
      const matches = words.every(word => text.includes(word))
        && (!format.value || card.dataset.explorerKind === format.value)
        && (!era.value || card.dataset.explorerEra === era.value);
      card.hidden = !matches;
      if (matches) count++;
    }
    result.textContent = `${count} of ${cards.length} entries`;
    empty.hidden = count !== 0;
  };
  search.addEventListener('input', render);
  format.addEventListener('change', render);
  era.addEventListener('change', render);
  reset.addEventListener('click', () => {
    search.value = format.value = era.value = '';
    render();
    search.focus();
  });
  controls.hidden = false;
  render();
})();
