# Anime Studio: authored scene timeline and dialogue

`/universe/anime-studio/dialogue.mjs` exports:

- `timeline(project)`: validates version 1, at most 120 scenes and 1–30 second finite numeric scene lengths. Returns `{scenes: [{scene,index,start,end,duration}], duration}` in seconds on integer-millisecond boundaries. Empty projects return zero duration.
- `sceneAt(project, seconds)`: returns the scene timing wrapper for the half-open interval containing a time, or null outside the project.
- `buildVtt(project)`: emits standards-compatible WebVTT, with one authored dialogue cue per nonempty scene. Cue timing is the entire scene, not automatic speech alignment or AI transcription. Dialogue and speaker are bounded, control characters removed and VTT markup escaped. It does not generate speech.
- `createVoicePreview()`: detects browser SpeechSynthesis API support without enumerating voices. Only call `listVoices()` from an explicit user gesture; returns local-only `{name,lang,default}` entries. `speak({text,voice:{name,rate,pitch}}, {onStart,onEnd,onError})` must be invoked by an explicit user action. It validates the selected local voice again, bounds rate/pitch and cancels earlier preview. Returns `{ok,reason?}`. The result is only a preview, never recorded or mixed into video output. `cancel()` stops the preview. No voices are requested automatically or sent to a network service; voices with an unknown or false `localService` are rejected.

If the browser has no local installed voice, users can still author dialogue, export captions, and use separately imported narration. Do not advertise generated or export-captured speech. If the browser has device-local voices, its own voice quality and supported languages vary; exact availability is shown on request.

Verification: `node --test tests/anime-dialogue.test.mjs`; `python tests/anime-dialogue-browser.py` (set `CHROMIUM` if needed). Browser QA checks actual native WebVTT cue parsing, timeline, explicit voice availability, fallback and zero network calls outside the local test origin. Chromium desktop/mobile-emulated environments exposed zero installed local voices; therefore actual local narration quality was not verified, while voice dispatch and controls are tested via injected API fixtures.
