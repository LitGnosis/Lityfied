// Progressive enhancement: the existing Watch lineup remains the only media
// player. A native modal moves that DOM node; no copied player or new source.
const HISTORY_KEY = 'lityfiedWatchTheater';

export function seekBy(video, delta) {
  if (!video || !Number.isFinite(delta) || !Number.isFinite(video.duration) || video.duration <= 0 ||
      !Number.isFinite(video.currentTime) || video.readyState < 1) return false;
  try {
    video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + delta));
    return true;
  } catch { return false; }
}

export function mountTheater(doc = globalThis.document, win = globalThis.window) {
  if (!['/', '/watch', '/universe/tv.html'].includes(win?.location?.pathname)) return null;
  const dialog = doc?.getElementById('watch-app-theater');
  const section = doc?.getElementById('lityfied-tv');
  const player = section?.querySelector('#lityfied-tv-player');
  if (!dialog || !section || !player || typeof dialog.showModal !== 'function' ||
      typeof dialog.close !== 'function' || dialog.dataset.theaterReady) return null;
  dialog.dataset.theaterReady = 'true';
  const create = (name, className, text = '') => {
    const element = doc.createElement(name);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };
  const bar = create('header', 'watch-theater-bar'), title = create('p', 'watch-theater-brand', 'LITYFIED · THEATER');
  const controls = create('div', 'watch-theater-controls'), close = create('button', 'watch-theater-close', '← Back');
  const back = create('button', 'watch-theater-seek', '−10s'), forward = create('button', 'watch-theater-seek', '+10s');
  const lineup = create('button', 'watch-theater-lineup', 'Lineup');
  const report = create('p', 'watch-theater-status'), stage = create('div', 'watch-theater-stage');
  for (const button of [close, back, forward, lineup]) button.type = 'button';
  close.setAttribute('aria-label', 'Close theater');
  lineup.setAttribute('aria-label', 'Go to lineup');lineup.setAttribute('aria-expanded','false');
  back.setAttribute('aria-label', 'Seek backward 10 seconds');
  forward.setAttribute('aria-label', 'Seek forward 10 seconds');
  report.setAttribute('role', 'status'); report.setAttribute('aria-live', 'polite');
  controls.append(back, forward, lineup, close); bar.append(title, controls);
  dialog.append(bar, report, stage);
  let marker = null, trigger = null, stamp = null, serial = 0, pendingBack = false, blockLatePlay = false;
  let gesture = null, previousTap = null;
  const present = () => marker !== null;
  function lineupButton(slug) {
    // Compare literal slugs already present in the actual player; no selector
    // interpolation from user-supplied data and no second catalog.
    return Array.from(section.querySelectorAll('[data-tv-slug]')).find(button => button.dataset.tvSlug === slug);
  }
  function ready() {
    const enabled = Number.isFinite(player.duration) && player.duration > 0 && player.readyState >= 1;
    back.disabled = forward.disabled = !enabled;
  }
  function offset(delta) {
    if (!present() || !seekBy(player, delta)) return;
    report.textContent = delta < 0 ? 'Moved back up to 10 seconds.' : 'Moved forward up to 10 seconds.';
  }
  function restore(returnFocus = true) {
    if (!marker) return;
    const focusTarget = trigger, position = marker;
    marker = trigger = null; gesture = previousTap = null;
    // Pause before moving and again after the modal closes. A loading HLS
    // request can finish later; the play guard below catches that too.
    blockLatePlay = true; player.pause();
    position.replaceWith(section);
    if (dialog.open) dialog.close();
    player.pause();
    dialog.classList.remove('watch-theater-lineup-open');lineup.setAttribute('aria-expanded','false');
    report.textContent = '';
    if (returnFocus && focusTarget?.isConnected) {
      try { focusTarget.focus({ preventScroll: true }); } catch { focusTarget.focus(); }
    }
  }
  function clearHistoryMarker() {
    const state = win.history.state;
    if (!state || typeof state !== 'object' || !(HISTORY_KEY in state)) return;
    const next = { ...state }; delete next[HISTORY_KEY];
    try { win.history.replaceState(next, '', win.location.href); } catch { /* Site navigation still works. */ }
  }
  function requestClose() {
    if (!present()) return;
    const ownsHistory = stamp !== null && win.history.state?.[HISTORY_KEY] === stamp;
    restore();
    stamp = null;
    if (ownsHistory) {
      pendingBack = true;
      try { win.history.back(); } catch { pendingBack = false; clearHistoryMarker(); }
      // Restricted embedded contexts can reject traversal without an event.
      win.setTimeout(() => { if (pendingBack) { pendingBack = false; clearHistoryMarker(); } }, 1000);
    }
  }
  function open(slug, origin = doc.activeElement) {
    if (pendingBack) return false;
    const button = lineupButton(slug);
    if (!button || button.disabled || !section.parentNode) return false;
    if (present()) { button.click(); return true; }
    marker = doc.createComment('lityfied theater original position');
    section.before(marker); trigger = origin; blockLatePlay = false;
    stage.append(section);
    try { dialog.showModal(); }
    catch { restore(); return false; }
    ready();
    stamp = String(++serial) + ':' + String(Date.now());
    try {
      const prior = win.history.state;
      win.history.pushState({ ...(prior && typeof prior === 'object' ? prior : {}), [HISTORY_KEY]: stamp }, '', win.location.href);
    } catch { stamp = null; }
    close.focus({ preventScroll: true });
    // The existing lineup handler retains its quality switcher, captions,
    // media keys, local playback preference, and bounded recovery.
    button.click();
    return true;
  }
  doc.addEventListener('click', event => {
    if (event.defaultPrevented || event.button > 0) return;
    const origin = event.target?.closest?.('a[data-watch-app-play],button[data-watch-app-play]');
    if (!origin || !origin.dataset.watchAppPlay || origin.disabled) return;
    if (origin.matches('a') && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
    if (open(origin.dataset.watchAppPlay, origin)) event.preventDefault();
  });
  close.addEventListener('click', requestClose);
  dialog.addEventListener('cancel', event => { if (present()) { event.preventDefault(); requestClose(); } });
  dialog.addEventListener('close', () => { if (present() && !dialog.open) requestClose(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) requestClose(); });
  win.addEventListener('popstate', event => {
    pendingBack = false;
    if (present() && event.state?.[HISTORY_KEY] !== stamp) { restore(); stamp = null; }
    else if (!present() && event.state?.[HISTORY_KEY]) clearHistoryMarker();
  });
  win.addEventListener('pagehide', () => { restore(false); stamp = null; });
  win.addEventListener('pageshow', event => { if (event.persisted && !present()) clearHistoryMarker(); });
  // Do not let an HLS manifest completing after a close restart the released
  // player. The next trusted interaction with the original player unlocks it.
  for (const event of ['pointerdown', 'keydown', 'click']) section.addEventListener(event, input => {
    if (input.isTrusted && !present()) blockLatePlay = false;
  }, true);
  player.addEventListener('play', () => { if (blockLatePlay && !present()) player.pause(); }, true);

  back.addEventListener('click', () => offset(-10));
  forward.addEventListener('click', () => offset(10));
  lineup.addEventListener('click', () => {
    const opened=dialog.classList.toggle('watch-theater-lineup-open');lineup.setAttribute('aria-expanded',String(opened));
    if(!opened){lineup.focus();return;}
    const active = section.querySelector('[data-tv-slug][aria-pressed="true"]') || section.querySelector('[data-tv-slug]');
    if (active) { active.focus({ preventScroll: true }); active.scrollIntoView({ block: 'nearest' }); }
  });
  for (const event of ['loadedmetadata', 'durationchange', 'emptied']) player.addEventListener(event, ready);
  function side(event) {
    const bounds = player.getBoundingClientRect(), x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    if (bounds.width <= 0 || bounds.height <= 0 || x < 0 || x > bounds.width ||
        y < 0 || y > bounds.height - Math.max(44, bounds.height * .15)) return null;
    return x < bounds.width * .4 ? -10 : x > bounds.width * .6 ? 10 : null;
  }
  player.addEventListener('pointerdown', event => {
    if (!present() || event.pointerType !== 'touch' || !event.isPrimary) return;
    const direction = side(event);
    gesture = direction ? { id: event.pointerId, x: event.clientX, y: event.clientY, direction, at: win.performance.now() } : null;
  });
  player.addEventListener('pointercancel', () => { gesture = previousTap = null; });
  player.addEventListener('pointerup', event => {
    const start = gesture; gesture = null;
    if (!present() || !start || start.id !== event.pointerId || side(event) !== start.direction ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 24 || win.performance.now() - start.at > 350) {
      previousTap = null; return;
    }
    const now = win.performance.now();
    if (previousTap && previousTap.direction === start.direction && now - previousTap.at <= 350 &&
        Math.hypot(event.clientX - previousTap.x, event.clientY - previousTap.y) <= 48) {
      previousTap = null;
      if (event.cancelable) event.preventDefault();
      offset(start.direction);
    } else previousTap = { direction: start.direction, x: event.clientX, y: event.clientY, at: now };
  });
  ready();
  return Object.freeze({ open, close: requestClose });
}

if (typeof document !== 'undefined') mountTheater();
