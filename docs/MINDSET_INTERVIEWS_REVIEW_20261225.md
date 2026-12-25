# Mindset & Soul: reviewed, open educational interviews

**Scope:** Native adult/general-audience, separate VOD route /watch/mindset. No proxy, rehosting, redistribution of master files, live channel, advertisements, registration, analytics, tracking, child-route integration, hosted accounts, Stripe changes, third-party passive connection, or new spend. Actual viewer Play initiates an anonymous direct request to the publisher's exact HD MP4 URL; native controls support stopping, seeking, volume, and English source auto captions. No claim of Lityfied production, endorsement, feature-film quality or established proof of a speaker's hypothesis. If runtime/resolution differ or source fails, stop playback and retain original publisher URL.

## Rights and provenance

- VPRO, Dutch public broadcaster, and the Netherlands Institute for Sound and Vision released the raw scientific interviews for reuse: https://themindoftheuniverse.org/about.
- Each exact source page below expressly permits copying, modification, dissemination and exhibition **including commercial purposes**, subject to CC BY-SA 4.0 attribution and share-alike. The page identifies title, VPRO creator, original reference, and license link. The exact official HTTPS streaming MP4 is in each page's native player markup. No license assertion inferred merely from a third-party upload.
- License: https://creativecommons.org/licenses/by-sa/4.0/. Original source pages and local caption NOTE include exact title, VPRO credit, source, license and caption conversion notice. Videos not edited. Original abstract SVG cover art is separate Lityfied presentation artwork, not false portraits or source frames.
- Publisher's own practitioners’ report on consent, production and publication: https://publications.beeldengeluid.nl/pub/600/MotU-Public-Broadcasting-Content-in-the-Commons-final.pdf#page=11 (camera footage rights conveyed to VPRO; scientists informed of freely reusable footage; clean versions of interviews prepared).
- Both chosen items are raw spoken interviews, not edited television episodes or music releases. Their official transcript contains continuous conversation; no music/song/soundtrack/clip cues were identified. The source’s automatic captions may contain transcription errors, and are identified as such. No music added. The separate additional future candidates (Nicky Clayton and Charles Spence) should remain unpublished without further content review of references to music, dance, experiments or other footage.

## Exact two verified masters (25 Dec 2026 UTC)

| Original title | Original source | Verified streaming URL | Runtime | Coded tracks |
| --- | --- | --- | --- | --- |
| Donald Hoffman on what reality is | https://themindoftheuniverse.org/play?id=Donald_Hoffman | https://peertube.beeldengeluid.nl/static/webseed/10e8d4ab-7007-40c8-84b2-eab301d8f181-1080.mp4 | 2921.920 s | 1924×1080 H.264 / AAC, 467229577 bytes |
| John List on changing the rules of economy | https://themindoftheuniverse.org/play?id=John_List | https://peertube.beeldengeluid.nl/static/webseed/305df4b1-5001-4b9d-81c2-11cb0be5047e-1080.mp4 | 2940.720 s | 1924×1080 H.264 / AAC, 520066961 bytes |

Exact GET with Range bytes=0–1023 and Origin https://lityfied.com returned **206** with Content-Range/Content-Length 1024, Content-Type video/mp4, Access-Control-Allow-Origin * for each. ffprobe confirmed dimensions, duration and both tracks. Actual desktop 1440×900 and mobile-touch 390×844 Chromium native playback under the new route's exact CSP succeeded for both: currentTime advanced beyond one second then advanced further, 1924×1082 display pixels due to presentation aspect, muted=false, volume=1, AAC decoded byte counters >30,000; 466 and 426 captions loaded with text track showing. External source received no cookies or referrer; only exact source requested after Play, and no other outside request. No real iPhone Safari certification; Linux WebKit unavailable in this environment due to missing native libraries. Standard H.264/AAC MP4 and playsinline native playback are used.

## Caption integrity

Publisher SRT files:
- https://themindoftheuniverse.org/static/transcripts/Donald_Hoffman/Donald_Hoffman.srt — SHA-256 f2c483a6ae11b786021209a7e279a1136dba85c324753d64041ada7e154aa89e; 466 cues, last 48:41.410, source first cue decimal fractions supplied with 1–2 digits.
- https://themindoftheuniverse.org/static/transcripts/John_List/John_List.srt — SHA-256 e7aee5017df352bdc82942bc285ab3ab95343831cc5ab436822b02e7005aa688; 426 cues.

Decimal comma timestamps use decimal fractional seconds. Right-padded 1–2 digit source fractions to three digits without changing numeric time, trimmed non-rendered trailing whitespace, then used existing scripts/srt-to-vtt.mjs caption converter (ordered cues, escaping and bounded input). VTT header NOTE records credit/license and conversion. No editorial correction, automated extra captions or transcription accuracy guarantee. The route supplies native caption controls and publisher transcript fallback.

## Test steps

    node --test tests/mindset-interviews.test.mjs tests/public-surface-security.test.cjs scripts/discovery-index-smoke.test.cjs
    CHROMIUM=/path/to/chromium python tests/mindset-interviews-browser.py
    # Optional bounded direct publisher response/decoder proof, never required in CI:
    VERIFY_VPRO_REMOTE=1 CHROMIUM=/path/to/chromium python tests/mindset-interviews-browser.py

Offline browser QA aborts exact external source requests to prove fail-closed source fallback, stop/close and restoration of the initiating card's keyboard focus, no prefetch or persistence, and responsive layout. Actual remote test proves sound decode, actual clocks, captions and range traffic with no third-party contact before Play. Family path source inspection rejects all new route and media references. Canonical /watch/mindset alone is indexed; raw static alias and query/preview hosts stay noindex. No paid hosting or media downloads committed.
