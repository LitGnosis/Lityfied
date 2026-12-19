# Scene Studio export and theater handoff

The editor runs locally and exports `episode-export.json`. Editing, playback, and exporting do not upload or publish media. Dragged files are local previews; the JSON contains only same-origin URL paths. It contains no blobs, embedded image bytes, browser storage, or file paths from your computer.

## Associate reviewed artwork

1. Preview the image by dropping a PNG, WebP, or JPG on its layer. Use artwork and audio you have rights to use.
2. If it is ready for a staging build, copy it under `public/media/` with a simple filename and enter its corresponding URL path, e.g. `/media/programming/seeker.webp`. Existing public art may also use a `/universe/` path. Never enter external URLs, `blob:` or `data:` paths, or local filesystem paths.
3. Export the episode JSON. Open it in Scene Studio via Import to confirm the captions, order, timing, and settings survive a round trip. Use the local server to check registered artwork paths at their exact spelling. A blank path intentionally yields no image for that layer; previewed local bytes are **not** included with JSON.

## Staged theater preview

Use a separate local review checkout, not the live branch. Back up `public/universe/programming-theater/screenings.js`. Leave `window.LityfiedTheaterScreenings` and `window.LityfiedCodexLanternComic` untouched. In the staged checkout only, replace the `window.LityfiedTheaterActs` assignment with `window.LityfiedTheaterActs = (<paste the entire reviewed JSON object here>).acts;`. This is an external JavaScript file, not an HTML inline-script paste. Use the regular theater URL with `#painted`, select Play timed scenes, and check transitions and artwork on desktop and mobile. The episode JSON's top-level `title` is editor metadata; the existing theater header remains the current The Programming header. Do not deploy the pilot merely to make the editor available.

Each `acts` entry maps to one timed story beat. `duration` is integer milliseconds, `background` is optional, `character` and `foreground` may point to registered alpha artwork, and `depth` values are between 0 and 1. Screen settings include `rim` ('gold' or 'magenta'), `camera` ('none', 'push', 'pull', or 'shake'), and the optional booleans `impact`, `stepped`, `grain`, and `lighting`. `cue` ('none', 'hum', 'fracture', or 'chord') is synthesized only with opt-in theater sound. The flare is bounded and disabled in reduced motion. An active user preference overrides the authored frame cadence. Neither the JSON nor the player generates a voice performance or a rendered movie.

Run the schema round-trip and rejection tests with:

```sh
node --test scripts/scene-studio-schema.test.cjs
```
