(() => {
  'use strict';
  const groups = [...document.querySelectorAll('[data-caption-group]')];
  if (!groups.length) return;
  for (const group of groups) {
    const video = group.querySelector('video');
    const controls = group.querySelector('[data-caption-controls]');
    const status = group.querySelector('[data-caption-status]');
    if (!video || !controls || !status) continue;
    const choices = [...controls.querySelectorAll('button[data-caption-choice]')];
    const trackElements = () => [...video.querySelectorAll('track')].filter(t=>['captions','subtitles'].includes(t.kind) && t.src);
    const refresh = () => {
      const tracks = trackElements();
      const showing = tracks.find(t=>t.track.mode==='showing');
      const current = showing?.srclang || 'off';
      for (const button of choices) {
        const choice = button.dataset.captionChoice;
        const available = choice==='off' || tracks.some(t=>t.srclang===choice);
        button.hidden = !available; button.disabled = !available;
        button.setAttribute('aria-pressed', String(choice===current));
      }
      controls.hidden = !tracks.length;
      status.textContent = showing ? (showing.label || showing.srclang) + ' captions on. Original audio unchanged.' : 'Captions off. Original audio only; localized audio is not verified.';
    };
    controls.addEventListener('click', event=>{
      const button = event.target.closest('button[data-caption-choice]');
      if (!button || button.disabled) return;
      const choice = button.dataset.captionChoice;
      const tracks = trackElements();
      if (choice!=='off' && !tracks.some(t=>t.srclang===choice)) return;
      for (const track of tracks) track.track.mode = track.srclang===choice ? 'showing' : 'disabled';
      refresh();
    });
    video.textTracks.addEventListener('change',refresh);
    video.textTracks.addEventListener('addtrack',refresh);
    video.textTracks.addEventListener('removetrack',refresh);
    new MutationObserver(refresh).observe(video,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
    refresh();
  }
  // The user starts playback. Keep other videos on the page from competing.
  document.addEventListener('play',event=>{
    if (!(event.target instanceof HTMLVideoElement)) return;
    for (const other of document.querySelectorAll('video')) if (other!==event.target&&!other.paused) other.pause();
  },true);
})();
