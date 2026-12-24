(() => {
  'use strict';
  const button = document.querySelector('[data-print-evaluation]');
  if (!button) return;
  button.hidden = false;
  button.addEventListener('click', () => window.print());
})();
