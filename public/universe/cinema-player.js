(() => {
  'use strict';

  const vendor = '/universe/vendor/hls-1.7.5.light.min.js';
  let modulePromise;
  function loadHls() {
    if (window.Hls?.version === '1.7.5') return Promise.resolve(window.Hls);
    if (!modulePromise) {
      modulePromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = vendor;
        script.onload = () => window.Hls?.version === '1.7.5' ? resolve(window.Hls) : reject(new Error('HLS.js version mismatch'));
        script.onerror = () => reject(new Error('HLS.js could not load'));
        document.head.append(script);
      });
    }
    return modulePromise;
  }
  function localManifest(value) {
    if (!value) return null;
    try {
      const url = new URL(value, location.origin);
      return url.origin === location.origin && url.pathname.endsWith('.m3u8') ? url.href : null;
    } catch { return null; }
  }
  class CinemaPlayer {
    constructor(video) {
      this.video = video;
      this.mode = 'mp4';
      this.sequence = 0;
      video.addEventListener('error', () => {
        if (this.mode === 'native-hls' && video.error) this.fallback(this.sequence);
      }, true);
    }
    stopEngine() {
      clearTimeout(this.deadline);
      this.engine?.destroy();
      this.engine = null;
    }
    prepare(position, play) {
      const video = this.video;
      if (position > 0 && Number.isFinite(position)) {
        const request = this.sequence;
        video.addEventListener('loadedmetadata', () => {
          if (this.sequence === request && position < video.duration) video.currentTime = position;
        }, { once: true });
      }
      if (play) video.play()?.catch(() => {});
    }
    setMp4() {
      this.video.src = this.mp4;
      this.video.load();
    }
    fallback(request) {
      if (request !== this.sequence || this.mode === 'mp4') return;
      const position = this.video.currentTime || this.resumeAt;
      const play = !this.video.paused || (!this.video.currentTime && this.autoplay);
      ++this.sequence;
      this.mode = 'mp4';
      this.stopEngine();
      this.setMp4();
      this.prepare(position, play);
    }
    load({ mp4, manifest, autoplay = false, resumeAt = 0, preferJs = false }) {
      const request = ++this.sequence;
      this.stopEngine();
      this.video.pause();
      this.mp4 = mp4;
      this.autoplay = autoplay;
      this.resumeAt = resumeAt;
      const stream = localManifest(manifest);
      if (!stream) {
        this.mode = 'mp4';
        this.setMp4();
        this.prepare(resumeAt, autoplay);
      } else {
        this.video.removeAttribute('src');
        this.video.load();
        const native = !!this.video.canPlayType('application/vnd.apple.mpegurl');
        this.mode = native && !preferJs ? 'native-hls' : 'hls-js';
        this.deadline = setTimeout(() => this.fallback(request), 12000);
        this.video.addEventListener('loadeddata', () => {
          if (request === this.sequence) clearTimeout(this.deadline);
        }, { once: true });
        const loadNative = () => {
          if (request !== this.sequence) return;
          this.mode = 'native-hls';
          this.video.src = stream;
          this.video.load();
          this.prepare(resumeAt, autoplay);
        };
        if (this.mode === 'native-hls') {
          loadNative();
        } else {
          loadHls().then((Hls) => {
            if (request !== this.sequence) return;
            if (!Hls.isSupported()) return native ? loadNative() : this.fallback(request);
            const engine = this.engine = new Hls({
              // No blob worker permission is needed. Restrict child manifest and segment URLs too.
              enableWorker: false,
              xhrSetup: (_xhr, url) => {
                if (new URL(url, location.origin).origin !== location.origin) throw new Error('Only first-party HLS resources are allowed');
              }
            });
            engine.on(Hls.Events.ERROR, (_event, detail) => {
              if (detail.fatal) this.fallback(request);
            });
            engine.on(Hls.Events.MANIFEST_PARSED, () => {
              if (request === this.sequence) this.prepare(resumeAt, autoplay);
            });
            engine.attachMedia(this.video);
            engine.loadSource(stream);
          }).catch(() => native ? loadNative() : this.fallback(request));
        }
      }
    }
  }
  // Browser/OS media keys are optional. Claim only while the viewer has
  // started a real title; no artwork request or background audio service.
  function createCinemaSession(video, { play, pause, previous, next } = {}) {
    const session = navigator.mediaSession;
    let claimed = false;
    const actions = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack'];
    const bind = (name, handler) => {
      try { session?.setActionHandler(name, handler || null); } catch { /* Unsupported OS action. */ }
    };
    const seek = target => {
      if (!claimed || !Number.isFinite(target) || !Number.isFinite(video.duration) || video.duration <= 0) return;
      try { video.currentTime = Math.max(0, Math.min(video.duration, target)); } catch { /* Native controls remain available. */ }
    };
    function state() {
      if (!claimed) return;
      try { session.playbackState = video.paused ? 'paused' : 'playing'; } catch { /* Browser not exposing state. */ }
      if (Number.isFinite(video.duration) && video.duration > 0 && Number.isFinite(video.currentTime) && video.playbackRate > 0) {
        try { session.setPositionState({ duration: video.duration, position: Math.min(video.duration, Math.max(0, video.currentTime)), playbackRate: video.playbackRate }); } catch { /* Optional API. */ }
      }
    }
    function claim(title, canPrevious = false, canNext = false) {
      if (!session || typeof window.MediaMetadata !== 'function') return false;
      try { session.metadata = new window.MediaMetadata({ title, artist: 'Lityfied Studio' }); } catch { return false; }
      claimed = true;
      bind('play', () => { if (claimed) play?.(); });
      bind('pause', () => { if (claimed) pause?.(); });
      bind('seekbackward', event => seek(video.currentTime - (Number.isFinite(event?.seekOffset) ? event.seekOffset : 10)));
      bind('seekforward', event => seek(video.currentTime + (Number.isFinite(event?.seekOffset) ? event.seekOffset : 10)));
      bind('seekto', event => seek(event?.seekTime));
      bind('previoustrack', canPrevious ? () => { if (claimed) previous?.(); } : null);
      bind('nexttrack', canNext ? () => { if (claimed) next?.(); } : null);
      state();
      return true;
    }
    function clear() {
      if (!claimed) return;
      claimed = false;
      for (const action of actions) bind(action, null);
      try { session.metadata = null; session.playbackState = 'none'; session.setPositionState(); } catch { /* Browser optional. */ }
    }
    return Object.freeze({ claim, state, clear });
  }
  window.CinemaPlayer = CinemaPlayer;
  window.createCinemaSession = createCinemaSession;
})();
