# Screening Network localization · release checklist

The first-party playable masters in this review are The Borrowed Door, The Programming development teaser, Lityfied Studio Ident and Vespera and the Seventh Window. Selectable English and Spanish tracks belong to those exact edits. For non-spoken audio use matching accessibility descriptions; for spoken Spanish translations use subtitle tracks, not a claim of dubbing. The Spanish descriptions describe the story, not a translated audio track. Third-party embeds use their own providers' availability and captions. This repo does not publish, extract, or replace those tracks.

## Entry template for a future title
Add the equivalent localized record to the catalog and the player data when the studio controls the master. This is a schema example, not a title to publish:

```json
{
  "id": "unique-slug",
  "media": "/universe/path/to/approved-master.mp4",
  "durationSeconds": 0,
  "poster": "/universe/path/to/approved-16x9.webp",
  "spokenLanguage": "en",
  "tracks": [
    {"kind":"captions","language":"en","label":"English (CC)","src":"/universe/path/to/en.vtt"},
    {"kind":"subtitles","language":"es","label":"Español","src":"/universe/path/to/es.vtt"}
  ],
  "localizations": {
    "en":{"title":"Master title","kind":"Format label","description":"Accurate original synopsis."},
    "es":{"title":"Título localizado","kind":"Formato","description":"Sinopsis aprobada."}
  }
}
```

Use BCP 47 language tags for new languages (e.g. `pt-BR`, `fr`, `hi`, `ja`, `ar`) and keep titles/copy separate from text tracks and spoken-audio language. Do not list an unreviewed language in a selector. Add language choices only once tracks and copy are present; include native layout/direction testing as appropriate. Transcripts, credits, image rights, and timing must be cleared with the actual master. Validate signed-out playback, media range support, cue order/duration and at least one installed track per declared language before rollout.
