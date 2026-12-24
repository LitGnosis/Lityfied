// Authored scene timing and subtitles; no transcription, remote inference,
// audio export or automatic speech. Only explicitly selected local voices are used.
export const MAX_SCENES = 120;
export const MAX_DIALOGUE = 500;
const toMs = seconds => Math.round(seconds * 1000);
const bounded = (value, min, max, fallback) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

export function timeline(project) {
  if (!project || project.version !== 1 || !Array.isArray(project.scenes) || project.scenes.length > MAX_SCENES) {
    throw new TypeError('Invalid or oversized anime scene list.');
  }
  let cursor = 0;
  const scenes = project.scenes.map((scene, index) => {
    if (!scene || typeof scene.duration !== 'number' || !Number.isFinite(scene.duration) || scene.duration < 1 || scene.duration > 30) {
      throw new RangeError('Each scene duration must be between 1 and 30 seconds.');
    }
    const duration = toMs(scene.duration);
    const entry = { scene, index, start: cursor / 1000, end: (cursor + duration) / 1000, duration: duration / 1000 };
    cursor += duration;
    return entry;
  });
  return { scenes, duration: cursor / 1000 };
}

export function sceneAt(project, seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  const data = timeline(project);
  if (seconds >= data.duration) return null;
  return data.scenes.find(entry => entry.start <= seconds && seconds < entry.end) || null;
}

function clean(value, max = MAX_DIALOGUE) {
  if (typeof value !== 'string') return '';
  // VTT blank lines and timestamp injection are prevented, with text preserved
  // as a single caption. Strip control/bidi overrides while retaining scripts.
  return Array.from(value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/gu, ' ').trim()).slice(0, max).join('');
}
const escapeVtt = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function timestamp(seconds) {
  const ms = toMs(seconds), hours = Math.floor(ms / 3600000), minutes = Math.floor(ms / 60000) % 60, secs = Math.floor(ms / 1000) % 60;
  return [hours, minutes, secs].map(value => String(value).padStart(2, '0')).join(':') + '.' + String(ms % 1000).padStart(3, '0');
}

export function buildVtt(project) {
  const cues = timeline(project).scenes.flatMap(entry => {
    const dialogue = clean(entry.scene.dialogue), speaker = clean(entry.scene.speaker, 80);
    if (!dialogue) return [];
    return [timestamp(entry.start) + ' --> ' + timestamp(entry.end) + '\n' + escapeVtt(speaker ? speaker + ': ' + dialogue : dialogue)];
  });
  return 'WEBVTT\n\n' + (cues.length ? cues.join('\n\n') + '\n' : '');
}

export function createVoicePreview({ engine = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance } = {}) {
  const supported = Boolean(engine && typeof engine.getVoices === 'function' && typeof engine.speak === 'function' && typeof engine.cancel === 'function' && typeof Utterance === 'function');
  let current = null, generation = 0;
  function localVoices() {
    if (!supported) return [];
    try {
      return Array.from(engine.getVoices()).filter(v => v && v.localService === true && typeof v.name === 'string' && v.name);
    } catch { return []; }
  }
  // Call only from an explicit user action. Do not register voiceschanged or
  // preload voices on workspace initialization.
  function listVoices() {
    return localVoices().map(v => ({ name: v.name, lang: v.lang || '', default: v.default === true }));
  }
  function cancel() {
    generation++; current = null;
    if (!supported) return false;
    try { engine.cancel(); return true; } catch { return false; }
  }
  function speak({ text, voice = {} } = {}, callbacks = {}) {
    if (!supported) return { ok: false, reason: 'Local speech preview is not supported in this browser.' };
    const content = clean(text);
    if (!content) return { ok: false, reason: 'Enter authored dialogue to preview.' };
    const voices = localVoices();
    const chosen = voice.name ? voices.find(v => v.name === voice.name) : voices.find(v => v.default) || voices[0];
    if (!chosen) return { ok: false, reason: 'No selected device-local voice is available. Choose an installed local voice or use captions.' };
    cancel();
    const request = generation;
    try {
      current = new Utterance(content);
      current.voice = chosen;
      if (chosen.lang) current.lang = chosen.lang;
      current.rate = bounded(voice.rate, .5, 2, 1);
      current.pitch = bounded(voice.pitch, 0, 2, 1);
      const notify = (name, event) => { if (request === generation && typeof callbacks[name] === 'function') callbacks[name](event); };
      current.onstart = event => notify('onStart', event);
      current.onend = event => { if (request === generation) current = null; notify('onEnd', event); };
      current.onerror = event => { if (request === generation) current = null; notify('onError', event); };
      engine.speak(current);
      return { ok: true };
    } catch {
      current = null;
      return { ok: false, reason: 'The device-local voice could not start. Captions and timeline remain available.' };
    }
  }
  return Object.freeze({ supported, listVoices, speak, cancel });
}
