# Lityfied Studios × Lit Gnosis — original creative showcase release gate
The public route is /studio-licensing/creative-reel and its existing studio/commercial links. No child-route links, third-party playback, autoplay, forms, client claims, hosted rendering promises or registration. Only two or three genuinely complete original studio demonstrations, with sound and captions, can be released.

Add each QA-qualified demo as the fixed .mp4 (H.264 + AAC, fast-start, 5–180s), .jpg (source aspect), and .vtt (English, nonempty cue bounds) under public/studio-licensing/creative-reel/. Exact editorial order is forge-your-brand, gameplay-showcase, from-brief-to-deliverable; omit any incomplete demo entirely. Do not ship fixture or filler media.

For each ID run `node scripts/build-creative-reel.mjs --describe ID` to obtain exact encoded width, height, durationMs, bytes and SHA256. The tool checks MP4 structure and audio/video tracks but does not replace auditory/reproduction quality checks: independently play and decode the actual file, inspect caption sync and complete source rights review. Ensure any voices, sounds, graphics and game assets have appropriate documented rights. Use the `media` object verbatim in manifest.json. No external URLs or arbitrary asset paths are accepted.

Manifest schema (JSON shown as a schema, not publishable default data):
- schemaVersion: 1
- items: array of 2–3 entries in fixed editorial order.
- item.id: one of the IDs above; item.title: honest display title; item.scope: concise factual scope only; item.rights: originalStudio true, clientCommission false, reviewed true, note: specific reviewed source/provenance note (public, non-sensitive; no unverified voice or rights claims).
- item.media: object printed by --describe: durationMs, width, height, video/poster/captions fingerprints (bytes and sha256).

Run `node scripts/build-creative-reel.mjs --write` to create the final static HTML only from the exact reviewed manifest and local assets. Commit it with the asset trio(s), manifest, script, style, and narrow route/entry changes. `--check` and prebuild reject missing, mismatched, stale or unreviewed data; default test suite also validates actual production candidate files. The release metadata confirms file integrity, not ownership, commissioned work, results or paid usage rights.

QA:
- node --test tests/creative-reel.test.mjs
- CHROMIUM=/path/to/chromium python tests/creative-reel-browser.py (static candidate with strict CSP and byte ranges)
- CREATIVE_REEL_BASE=http://127.0.0.1:PORT CHROMIUM=/path/to/chromium python tests/creative-reel-browser.py after running built local Next; then repeat with existing production base after release. Verify correct CSP on both alias and direct HTML.
- Verify real poster/readable captions, audible track on intended devices, no auto-playing media or passive external requests, correct source-rights copy. Verify no client commission/results assertions. No new spending.
