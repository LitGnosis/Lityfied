'use strict';
(() => {
 const rankLabel = document.getElementById('passport-local-status');
 function showLocalRank() {
  const progress = window.ArchitectProgress;
  if (!progress || !rankLabel) return;
  const saved = progress.read();
  const rank = typeof progress.stageFor === 'function' ? progress.stageFor(saved.ids.length) : null;
  rankLabel.textContent = saved.available && rank ? rank[1] + ' · Local' : 'Local';
 }
 showLocalRank();
 window.addEventListener('architectprogress', showLocalRank);
 window.addEventListener('storage', event => {
  if (event.key === null || event.key === window.ArchitectProgress?.key) showLocalRank();
 });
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
