# Approved episode editions

No painted layer, voice, score, or timed captions are published through this manifest by default. Place reviewed media in the repository only with permission; a file appearing in `public/media` does not make it part of any screening.

After reviewing the exact image, mix, rights, and captions in a staging build, explicitly add a story entry to the frozen `approved` object in `approved-editions.js`. Supported catalog keys are `pilot`, `original`, `illusion-breaker`, and `lantern`. Glowville uses its own family-safe viewer and never consumes this manifest.

An approved entry has:
- `rightsReceipt` and `qaReceipt`: short non-sensitive references maintained privately; do not put private names, tokens, addresses, contracts or links here. Without both references, nothing is selected.
- `artwork`: map exact `/media/…` PNG, WebP, or JPEG paths to `{width, height}` pixel dimensions. Registered layers for a beat use one matching canvas; a broken/mismatched background falls back to the original illustration and optional broken layers hide.
- `audio`: map exact `/media/audio/…` MP3, WAV, M4A, or OGG paths to `{durationMs}`. Clips are per-beat, should start at beat time zero, and must fit the beat (up to 250ms container padding). Measured browser duration is checked. Tracks load only when the viewer opts into sound during timed playback. Native track failure does not interrupt the comic.
- `beats`: 1-based keyed objects containing optional `background`, `character`, `foreground`, `voice`, `score`, and `captions`. Each referenced artwork/track must also appear in the appropriate map. Captions are sorted, non-overlapping `{start, end, text}` intervals in integer milliseconds relative to the beat.

This adds a reviewed edition to the existing catalog in code. It never creates a new catalog card, rewrites a canonical beat, bypasses the user's mute or changes Passport awards. Save, reload the staged theater, check manual and timed playback, and verify reduced motion, artwork fallback, captions and audio. Only then consider a separately authorized release.
