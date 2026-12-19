(() => {
  'use strict';
  const root = document.getElementById('watch-audio');
  if (!root) return;
  const toggle = root.querySelector('button');
  const media = root.querySelector('audio');
  const status = root.querySelector('[role=status]');
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    if (!media.getAttribute('src')) media.src = media.dataset.source;
    media.hidden = false;
    media.play()?.catch(() => { status.textContent = 'Press play in the audio player, or open the original MP3.'; });
  });
  media.addEventListener('error', () => { status.textContent = 'Audio could not load. Try the original MP3 link.'; });
  media.addEventListener('playing', () => { status.textContent = ''; });
  document.addEventListener('play', (event) => {
    if (event.target === media) document.querySelectorAll('video').forEach((video) => video.pause());
    else if (event.target instanceof HTMLVideoElement) media.pause();
  }, true);
})();
