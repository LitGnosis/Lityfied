(() => {
  'use strict';
  const root = document.getElementById('lityfied-tv');
  if (!root) return;
  const player = root.querySelector('#lityfied-tv-player');
  const track = root.querySelector('#lityfied-tv-captions');
  const status = root.querySelector('#lityfied-tv-status');
  const playing = root.querySelector('#lityfied-tv-now');
  const direct = root.querySelector('#lityfied-tv-direct');
  const continuous = root.querySelector('#lityfied-tv-continuous');
  const next = root.querySelector('#lityfied-tv-next');
  const nextButton = root.querySelector('#lityfied-tv-next-button');
  const controls = root.querySelector('#lityfied-tv-controls');
  const buttons = Array.from(root.querySelectorAll('button[data-tv-program]'));
  const entries = [
    ['The Borrowed Door', '34 seconds', '/universe/the-borrowed-door.mp4', '/universe/the-borrowed-door-en.vtt'],
    ['Lityfied Studio Ident', '19 seconds', '/universe/lityfied-studio-ident.mp4', '/universe/lityfied-studio-ident-en.vtt'],
    ['Vespera and the Seventh Window', '60 seconds', '/universe/friday-lore/vespera-and-the-seventh-window/short.mp4', '/universe/friday-lore/vespera-and-the-seventh-window/en.vtt']
  ];
  if (![player, track, status, playing, direct, continuous, next, nextButton, controls].every(Boolean) || buttons.length !== entries.length) return;
  const firstPoster = player.poster;
  let active = 0;
  let playRequest = 0;
  let playerErrors = 0;
  const message = (value) => { status.textContent = value; };
  function updateNext() {
    const nextEntry = entries[active + 1];
    next.textContent = nextEntry ? 'Next up: ' + nextEntry[0] : 'End of the lineup. Choose a title above to replay.';
    nextButton.disabled = !nextEntry;
  }
  function choose(index) {
    const entry = entries[index];
    if (!entry) return;
    const request = ++playRequest;
    if (active !== index || player.error) {
      const captionMode = track.track && track.track.mode;
      player.pause();
      active = index;
      track.src = entry[3];
      if (captionMode && track.track) track.track.mode = captionMode;
      player.poster = index === 0 ? firstPoster : index === 1 ? '/universe/studio-front/ident.webp' : '/universe/friday-lore/vespera-and-the-seventh-window/poster.jpg';
      player.src = entry[2];
      player.load();
    } else if (player.ended) {
      player.currentTime = 0;
    }
    playing.textContent = entry[0] + ' · ' + entry[1];
    direct.href = entry[2];
    buttons.forEach((button, i) => { button.setAttribute('aria-pressed', String(i === index)); });
    updateNext();
    message('Selected: ' + entry[0] + '.');
    const errorCount = playerErrors;
    const attempt = player.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch((error) => {
        if (request !== playRequest || errorCount !== playerErrors || error.name === 'AbortError') return;
        message('Press play in the video player to start ' + entry[0] + '.');
      });
    }
  }
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => { playerErrors = 0; choose(index); });
  });
  nextButton.addEventListener('click', () => choose(active + 1));
  player.addEventListener('ended', () => {
    if (continuous.checked && entries[active + 1]) {
      choose(active + 1);
    } else {
      message('Finished: ' + entries[active][0] + '.');
    }
  });
  player.addEventListener('error', () => {
    if (!player.error) return;
    playerErrors += 1;
    message(entries[active][0] + ' could not load. Try the direct video link' +
      (entries[active + 1] ? ', play the next title, or choose another title.' : ' or choose another title.'));
  });
  document.addEventListener('play', (event) => {
    const other = event.target;
    if (String(other.tagName).toUpperCase() !== 'VIDEO') return;
    if (other === player) {
      document.querySelectorAll('video').forEach((video) => {
        if (video !== player && !video.paused) video.pause();
      });
    } else if (!player.paused) {
      player.pause();
    }
  }, true);
  updateNext();
  controls.hidden = false;
})();
