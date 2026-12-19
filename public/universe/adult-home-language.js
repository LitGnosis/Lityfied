(() => {
  'use strict';
  const key = 'lityfied:adult-home-language';
  const paths = new Set(['/', '/es', '/pt', '/fr', '/hi', '/ja', '/ar', '/de', '/ko', '/id']);
  if (!paths.has(location.pathname)) return;
  const nav = document.querySelector('[data-adult-home-language]');
  if (!nav) return;
  nav.addEventListener('click', event => {
    const link = event.target.closest('a');
    const path = link?.getAttribute('href');
    if (!paths.has(path)) return;
    try { localStorage.setItem(key, path); } catch {}
  });
  try {
    const saved = localStorage.getItem(key);
    if (paths.has(saved) && saved !== location.pathname) {
      nav.querySelectorAll('a').forEach(link => {
        if (link.getAttribute('href') === saved) link.dataset.preferred = 'true';
      });
    }
  } catch {}
})();
