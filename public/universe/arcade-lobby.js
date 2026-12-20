(() => {
  'use strict';
  const bar = document.getElementById('arcade-filters');
  const grid = document.getElementById('continuum-games');
  const status = document.getElementById('arcade-count');
  if (!bar || !grid || !status) return;

  // Future games are intentionally absent from the live catalog. After
  // deployment and keyboard/touch gameplay QA, add a normal catalog card
  // to the HTML grid with a data-game-type. No hidden/disabled teaser cards.
  const games = [...grid.querySelectorAll(':scope > article[data-game-type]')];
  const filters = [...bar.querySelectorAll('button[data-filter]')];
  if (!games.length) return;
  bar.hidden = false;
  status.hidden = false;
  function render(type) {
    let shown = 0;
    for (const game of games) {
      game.hidden = type !== 'all' && !game.dataset.gameType.split(/\s+/).includes(type);
      shown += Number(!game.hidden);
    }
    for (const button of filters) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === type));
    }
    status.textContent = shown === 1 ? '1 game shown' : `${shown} games shown`;
  }
  for (const button of filters) button.addEventListener('click', () => render(button.dataset.filter));
  render('all');
})();
