'use strict';
(() => {
 const modal = document.getElementById('home-screening');
 if (!modal || typeof modal.showModal !== 'function') return;
 const player = modal.querySelector('video');
 let opener;
 for (const link of document.querySelectorAll('[data-open-screening]')) {
  link.addEventListener('click', event => {
   if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || modal.open) return;
   try { modal.showModal(); } catch { return; }
   event.preventDefault();
   opener = link;
   player.play().catch(() => {});
  });
 }
 modal.addEventListener('close', () => { player.pause(); opener?.focus(); });
})();
