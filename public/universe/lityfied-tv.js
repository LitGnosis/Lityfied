(() => {
  'use strict';
  const root = document.getElementById('lityfied-tv');
  if (!root) return;
  const player = root.querySelector('#lityfied-tv-player');
  const tracks = [root.querySelector('#lityfied-tv-captions'), root.querySelector('#lityfied-tv-captions-es')];
  const trackTemplates = tracks.map(element => element?.cloneNode(false));
  const share = root.querySelector('#lityfied-tv-share');
  const titlePage = root.querySelector('#lityfied-tv-title-page');
  const status = root.querySelector('#lityfied-tv-status');
  const playing = root.querySelector('#lityfied-tv-now');
  const direct = root.querySelector('#lityfied-tv-direct');
  const continuous = root.querySelector('#lityfied-tv-continuous');
  const next = root.querySelector('#lityfied-tv-next');
  const nextButton = root.querySelector('#lityfied-tv-next-button');
  const retryButton = root.querySelector('#lityfied-tv-retry');
  const controls = root.querySelector('#lityfied-tv-controls');
  const buttons = Array.from(root.querySelectorAll('button[data-tv-program]'));
  const entries = [
    ['The Borrowed Door', '34 seconds', '/universe/the-borrowed-door.mp4', '/universe/the-borrowed-door-en.vtt', '/universe/the-borrowed-door-es.vtt'],
    ['Lityfied Studio Ident', '19 seconds', '/universe/lityfied-studio-ident.mp4', '/universe/lityfied-studio-ident-en.vtt', '/universe/lityfied-studio-ident-es.vtt'],
    ['Vespera and the Seventh Window', '60 seconds', '/universe/friday-lore/vespera-and-the-seventh-window/short.mp4', '/universe/friday-lore/vespera-and-the-seventh-window/en.vtt', '/universe/friday-lore/vespera-and-the-seventh-window/es.vtt'],
    ['The Programming — The Signal Beneath the Signal', '3 min 44 sec', '/universe/programming-episode-one/episode.mp4', '/universe/programming-episode-one/en.vtt', null, 224]
  ];
  if (![player, tracks[0], status, playing, direct, continuous, next, nextButton, controls].every(Boolean) || buttons.length !== entries.length) return;
  const cinema = window.CinemaPlayer ? new window.CinemaPlayer(player) : null;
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
  function choose(index, startAt = null, shouldPlay = true, directRetry = false) {
    const entry = entries[index];
    if (!entry) return;
    const request = ++playRequest;
    const manifest = directRetry ? null : buttons[index].dataset.tvHls;
    const changed = directRetry || active !== index || player.error;
    if (retryButton) retryButton.hidden = true;
    const reload = changed || (manifest && !player.dataset.hlsSelected);
    if (reload) {
      const captionModes = tracks.map((element) => element?.track.mode || 'disabled');
      player.pause();
      active = index;
      tracks.forEach((element, i) => {
        const url = entry[3 + i];
        if (!url) {
          if (element) {
            element.track.mode = 'disabled';
            element.remove();
            tracks[i] = null;
          }
          return;
        }
        if (element?.getAttribute('src') === url || !trackTemplates[i]) return;
        const replacement = trackTemplates[i].cloneNode(false);
        replacement.src = url;
        if (element) element.replaceWith(replacement);
        else player.appendChild(replacement);
        replacement.track.mode = captionModes[i];
        tracks[i] = replacement;
      });
      const restoreModes = () => {
        if (request === playRequest) tracks.forEach((element, i) => { if(element) element.track.mode = captionModes[i]; });
      };
      restoreModes();
      player.addEventListener("loadeddata", restoreModes, { once: true });
      player.poster = [firstPoster, '/universe/studio-front/ident.webp', '/universe/friday-lore/vespera-and-the-seventh-window/poster.jpg', '/universe/programming-episode-one/poster.webp'][index];
      delete player.dataset.hlsSelected;
      if (cinema && manifest && shouldPlay) {
        player.dataset.hlsSelected = 'true';
        cinema.load({ mp4: entry[2], manifest, autoplay: true, resumeAt: startAt ?? 0 });
      } else if (cinema) {
        cinema.load({ mp4: entry[2], resumeAt: startAt ?? 0 });
      } else {
        player.src = entry[2];
        player.load();
      }
    } else if (player.ended) {
      player.currentTime = 0;
    }
    if (startAt !== null && (!cinema || !reload)) player.currentTime = startAt;
    playing.textContent = entry[0] + ' · ' + entry[1];
    direct.href = entry[2];
    if (titlePage && buttons[index].dataset.tvSlug) titlePage.href = '/universe/watch-' + buttons[index].dataset.tvSlug + '.html';
    if (share && buttons[index].dataset.tvSlug) share.href = '/universe/tv.html?title=' + encodeURIComponent(buttons[index].dataset.tvSlug) + '#lityfied-tv';
    buttons.forEach((button, i) => { button.setAttribute('aria-pressed', String(i === index)); });
    updateNext();
    message((directRetry ? 'Retrying: ' : startAt === null ? 'Selected: ' : 'Resuming: ') + entry[0] + '.');
    if (cinema && manifest && cinema.mode !== 'mp4') return;
    if (!shouldPlay) return;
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
    if (active === 2 && player.ended && player.duration > 0 && player.currentTime >= player.duration - 0.5) {
      window.ArchitectProgress?.record('watch:vespera-ended');
    }
    if (continuous.checked && entries[active + 1]) {
      choose(active + 1);
    } else {
      message('Finished: ' + entries[active][0] + '.');
    }
  });
  retryButton?.addEventListener('click', () => {
    const resumeAt = player.currentTime;
    choose(active, Number.isFinite(resumeAt) && resumeAt > 0 ? resumeAt : null, true, true);
    player.focus();
  });
  function showPlaybackError() {
    if (cinema && cinema.mode !== 'mp4') return;
    playerErrors += 1;
    if (retryButton) retryButton.hidden = false;
    const recover = retryButton ? 'Retry this video, open the direct link' : 'Try the direct video link';
    message(entries[active][0] + ' could not load. ' + recover +
      (entries[active + 1] ? ', play the next title, or choose another title.' : ' or choose another title.'));
  }
  player.addEventListener('error', () => {
    if (player.error) showPlaybackError();
  });
  // For the first, static <source>, browsers can fire only on the child.
  player.querySelector('source')?.addEventListener('error', () => {
    if (!player.hasAttribute('src') && !player.dataset.hlsSelected) showPlaybackError();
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
  const memoryPanel = root.querySelector('#lityfied-tv-resume-panel');
  const remember = root.querySelector('#lityfied-tv-remember');
  const resume = root.querySelector('#lityfied-tv-resume');
  const forget = root.querySelector('#lityfied-tv-forget');
  const memoryStatus = root.querySelector('#lityfied-tv-memory-status');
  if ([memoryPanel, remember, resume, forget, memoryStatus].every(Boolean)) {
    const key = 'lityfied-tv-place-v1';
    let enabled = false;
    let place = null;
    let previousSecond = null;
    const lastPlayableSecond = (entry) => (entry[5] ?? Number.parseInt(entry[1], 10)) - 3;
    function renderMemory() {
      remember.checked = enabled;
      resume.hidden = !enabled || !place;
      forget.hidden = !enabled || !place;
      if (!place) return;
      const minutes = Math.floor(place.second / 60);
      const seconds = String(place.second % 60).padStart(2, '0');
      resume.textContent = 'Resume ' + entries[place.index][0] + ' at ' + minutes + ':' + seconds;
    }
    function storeMemory() {
      try {
        if (enabled) window.localStorage.setItem(key, JSON.stringify({
          enabled: true, media: place ? entries[place.index][2] : null, second: place?.second ?? null
        }));
        else window.localStorage.removeItem(key);
        return true;
      } catch {
        enabled = false;
        place = null;
        renderMemory();
        memoryStatus.textContent = 'This browser could not update saved playback. Manage it in your browser’s site data settings.';
        return false;
      }
    }
    try {
      const stored = JSON.parse(window.localStorage.getItem(key) || 'null');
      if (stored?.enabled === true) {
        enabled = true;
        const index = entries.findIndex((entry) => entry[2] === stored.media);
        if (index >= 0 && Number.isInteger(stored.second) && stored.second >= 5 &&
            stored.second <= lastPlayableSecond(entries[index])) place = { index, second: stored.second };
      }
    } catch { /* Blocked or invalid storage must not affect playback. */ }
    function savePlace(force) {
      if (!enabled || player.error || player.ended || player.readyState < 1) return;
      const second = Math.floor(player.currentTime);
      if (!Number.isFinite(second) || second < 5 || second > lastPlayableSecond(entries[active])) return;
      const sameEntry = place?.index === active;
      if (sameEntry && second === previousSecond) return;
      if (!force && sameEntry && previousSecond !== null && Math.abs(second - previousSecond) < 5) return;
      place = { index: active, second };
      previousSecond = second;
      if (storeMemory()) renderMemory();
    }
    player.addEventListener('timeupdate', () => savePlace(false));
    player.addEventListener('pause', () => savePlace(true));
    window.addEventListener('pagehide', () => savePlace(true));
    player.addEventListener('ended', () => {
      // Run in capture phase, before the queue advances to the next title.
      if (place?.index === active) {
        place = null;
        previousSecond = null;
        if (storeMemory()) renderMemory();
      }
    }, true);
    remember.addEventListener('change', () => {
      enabled = remember.checked;
      if (!enabled) place = null;
      previousSecond = null;
      if (storeMemory()) {
        renderMemory();
        memoryStatus.textContent = enabled ? 'This browser can now remember your place.' : 'Saved place cleared and remembering is off.';
      }
    });
    resume.addEventListener('click', () => {
      if (enabled && place) choose(place.index, place.second);
    });
    forget.addEventListener('click', () => {
      enabled = false;
      place = null;
      previousSecond = null;
      if (storeMemory()) {
        renderMemory();
        remember.focus();
        memoryStatus.textContent = 'Saved place cleared and remembering is off.';
      }
    });
    renderMemory();
    memoryPanel.hidden = false;
  }
  updateNext();
  const requested = new URLSearchParams(window.location.search).getAll('title');
  const selection = requested.length === 1 && requested[0] ? buttons.findIndex(button => button.dataset.tvSlug === requested[0]) : -1;
  if (selection > 0) choose(selection, null, false);
  controls.hidden = false;
})();

