/* Public installer; does not read/write account or engagement data. */
(() => {
  'use strict';
  const scope = '/illumination/';
  const start = scope + 'index.html?source=pwa';
  const here = location.pathname.startsWith(scope);
  let deferred, detail, action, panel;
  const isRunning = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isiOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function display() {
    if (!panel) return;
    panel.hidden = isRunning();
    if (action) action.textContent = here ? (deferred ? 'Install app' : 'Add to Home Screen') : 'Open install page';
  }
  window.addEventListener('beforeinstallprompt', e => {
    if (!here) return;
    e.preventDefault();
    deferred = e;
    display();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    if (panel) panel.hidden = true;
  });
  matchMedia('(display-mode: standalone)').addEventListener?.('change', display);
  function mount() {
    const host = document.querySelector('[data-illumination-install]') || (here && document.body);
    if (!host) return;
    panel = document.createElement('aside');
    panel.className = 'illumination-install';
    panel.setAttribute('aria-label', 'Install the Illumination app');
    action = document.createElement('button');
    action.type = 'button';
    detail = document.createElement('p');
    detail.id = 'illumination-install-instructions';
    detail.hidden = true;
    detail.setAttribute('role','status');
    action.setAttribute('aria-controls', detail.id);
    action.setAttribute('aria-expanded','false');
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Dismiss';
    close.setAttribute('aria-label', 'Dismiss install instructions');
    close.addEventListener('click', () => { panel.remove(); panel = null; });
    action.addEventListener('click', async () => {
      if (!here) { location.assign(start); return; }
      if (deferred) {
        const prompt = deferred;
        deferred = null;
        try { await prompt.prompt(); const answer = await prompt.userChoice; if (answer?.outcome === 'accepted') { panel.hidden = true; return; } }
        catch { /* Browser did not open the install UI; display native steps. */ }
        display();
      }
      detail.textContent = isiOS
        ? 'In Safari, tap Share, then Add to Home Screen, then Add.'
        : 'Open your browser menu and choose Install app or Add to Home Screen if available.';
      detail.hidden = false;
      action.setAttribute('aria-expanded','true');
    });
    panel.append(action,close,detail);
    host.append(panel);
    display();
    if (here && window.isSecureContext && 'serviceWorker' in navigator) {
      // Registration waits for the user to enter the adult tool. Family routes never call it.
      navigator.serviceWorker.register(scope + 'sw.js', {scope, updateViaCache:'none'}).catch(() => {
        // The ordinary online page remains usable if offline mode is unavailable.
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
