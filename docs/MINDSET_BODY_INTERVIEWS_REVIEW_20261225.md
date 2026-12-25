# Additive educational interviews: Physiology & Body and Psychology & AI

Independent follow-up to the exact two-interview release, based on local commit 3186a97. No payment, ads, hosted accounts, passive remote fetch, media rehosting, family, autoplay, scheduler or primary Watch route edits. Standalone route /watch/mindset adds two exact title cards and a Physiology & Body group; direct assets and links for an eventual home row:
- /watch/mindset#hans-clevers — poster /universe/mindset/assets/hans-clevers.svg
- /watch/mindset#pascale-fung — poster /universe/mindset/assets/pascale-fung.svg

## Exact rights and media

Both raw, clean original The Mind of the Universe VPRO interviews. Their individual publisher pages expressly permit commercial exhibition and reuse under CC BY-SA 4.0 with title, source, credit and license. Publisher preparation and consent documented in the original review doc. Original publisher SRT files downloaded independently; continuous conversation/translation, no music/song/soundtrack/clip cue matches, and no music added. No music tracks from edited TV episodes requested. Original abstract cover vectors, no fabricated portraits.

| Original title | Source | Exact reviewed HTTPS MP4 | Runtime | Coded tracks |
| --- | --- | --- | --- | --- |
| Pascale Fung on building robots with empathy | https://themindoftheuniverse.org/play?id=Pascale_Fung | https://peertube.beeldengeluid.nl/static/webseed/95a2b105-2eef-4ccf-acf7-a833fd0c340d-1080.mp4 | 2621.040 s | 1924×1080 H264, AAC English speech, 500484886 B |
| Chemist Hans Clevers replaces worn-down body parts with organoids created outside the body | https://themindoftheuniverse.org/play?id=Hans_Clevers | https://peertube.beeldengeluid.nl/static/webseed/67d535d1-f98c-4612-bd6a-8b2749ca102b-1080.mp4 | 4040.480 s | 1924×1080 H264, AAC Dutch speech, 639257572 B |

Source language corroboration: https://commons.wikimedia.org/wiki/Category:Videos_from_The_Mind_of_the_Universe_in_English and https://www.wikidata.org/wiki/Q1579050 (Dutch interview). English translation is explicitly labelled in the UI and available by default. Scientific interviews describe historical research or proposed ideas; not personal medical advice, treatments, or evidence of machine sentience.

Exact range GET with Lityfied origin returned HTTP206, 1024 bytes, correct Content-Range/Content-Type video/mp4 and Access-Control-Allow-Origin *. ffprobe confirmed the tracks and exact duration. Bounded native mobile-touch Chromium tests decoded both HD sources, advanced media clock and >30k AAC bytes, muted=false volume=1. No actual iPhone device certified. Source playback only explicit click under exact per-file CSP.

## Caption integrity

Hans source: https://themindoftheuniverse.org/static/transcripts/Hans_Clevers/Hans_Clevers.srt, SHA256 12ea8b10415178625531d865f1b242a13a19d96a405b86e4543964749c10647d, 745 source labels. Removed two blank lines inside existing cues (329 and 427) and one empty numbered cue 671; retained all nonempty source text and numeric timing. Result 744 renderable subtitles.
Pascale source: https://themindoftheuniverse.org/static/transcripts/Pascale_Fung/Pascale_Fung.srt, SHA256 f74be70a00e495fdd242ebf9342995227b8a41c561ad751b2adc2218424590f8, 473 source labels. Right-padded variable decimal fractional timestamp digits to 3 digits without altering numeric time. Source cue 97 has equal start and end 08:59.650; preserved its original question text in immediately following cue with the identical source starting timestamp, without inventing timing or dropping words. Result 472 renderable captions.

Both converted with the existing strict local SRT-to-VTT converter after the documented formatting repairs; each includes NOTE with VPRO, original title/source, CC BY-SA 4.0 and caption-conversion attribution. Original media unchanged, no editorial correction claim. Source transcript/caption-quality caveat displayed. Publisher-exported timing defects are corroborated by Commons TimedText for the exact original interviews. Exact four source URLs hardcoded, not dynamic harvesting. No new license, account, data or commercial commitment.

## Validation

    node --test tests/mindset-interviews.test.mjs tests/public-surface-security.test.cjs scripts/discovery-index-smoke.test.cjs
    CHROMIUM=/path/to/chromium python tests/mindset-interviews-browser.py
    VERIFY_VPRO_REMOTE=1 CHROMIUM=/path/to/chromium python tests/mindset-interviews-browser.py

9 focused static/security/index tests and both desktop/mobile offline fail-closed tests passed. Optional bounded direct real browser proof verifies audio bytes, actual media-clock progression and exact cue counts under CSP. All existing prior interview titles, public policy, indexing, and family isolation are retained. No scheduler/Watch rails edits. Not published.
