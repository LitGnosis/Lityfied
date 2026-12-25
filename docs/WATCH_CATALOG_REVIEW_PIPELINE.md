# Watch catalog candidate review (operator-only, $0)
Do not publish an Internet Archive item merely because it appears in a collection, title search, or its uploader asserts CC/public domain. A title's legal status, particular edition/transfer, source terms, poster artwork, soundtrack, caption and audience safety require independent review. These tools do not grant rights, download media, play external content, confirm a running TV schedule, or touch the production database. No hosted seed route, admin POST endpoint, API credential or payment change is included.

## Private metadata candidates
`scripts/seedWatchCatalog.mjs` is a Node CLI using only the fixed Internet Archive advancedsearch and exact-item metadata JSON endpoints (HTTPS GET, no redirects, 12s per request, 2 MiB streamed body, 60s run deadline plus current request, 1–10 rows, 1–2 pages, maximum 12 exact-item inspections). No arbitrary URL, host, user-defined query, media path, remote proxy or external feed import is accepted. The 20 fixed search lanes include the original 12 plus physiology/body, strategic philosophy (Machiavelli), analytical psychology (Jung, Freud), New Thought (Goddard, Shinn, Allen), Stoicism (Aurelius, Epictetus, Seneca), Eastern philosophy (Lao Tzu, Yogananda, Vivekananda), William James/pragmatism, and comparative mythology/religion (Campbell). These are metadata search lanes on one provider, not twenty licensed media providers. Names are discovery terms only: the author or public-domain text does not establish rights in a recording, translation, performance, music, or edition. All search claims remain **unverified**. The queue is local, ignored by Git, not served by Next, and idempotently deduplicated by Archive identifier (source memberships merge; initial evidence and inspected metadata retained). Its default file is `.watch-catalog/candidates.json`; the CLI initializes 18 manual review references for the requested four Blender project pages, seven NASA Cosmic Cycles source pages and seven additional requested film/cartoon titles pending exact edition identification. No sample test clips or fabricated relabeling/episodes are included.

```sh
node scripts/seedWatchCatalog.mjs --help
node scripts/seedWatchCatalog.mjs
node scripts/seedWatchCatalog.mjs --source educationalfilms --source nasa --rows 5 --pages 1
node scripts/seedWatchCatalog.mjs --source Film_Noir --rows 2 --inspect-first 1
node scripts/seedWatchCatalog.mjs --all --rows 5 --pages 1 --dry-run
# An exact existing candidate identifier may be inspected; arbitrary URL inputs are rejected:
node scripts/seedWatchCatalog.mjs --inspect <existing-identifier>
```

Failed/unreachable requests are reported, exit nonzero, and neither erase prior evidence nor create an approved title. All candidates remain `pending-rights-review`. The operator must explicitly review each exact item. A source's subject label, uploader license string, or title is never a rights decision, age rating or verified runtime. The candidate file cannot be imported directly into the public manifest.

## Curated adult-only open catalog
The separately curated `public/universe/open-catalog/reviewed-catalog.json` uses schema `lityfied-open-catalog/v1`. Review entries require title, identity, authentic official reference and specific rights evidence. A link-only reference is not a playable stream. Current production admits only the independently verified NASA remote silent variants of ten minutes or more at 1080p, with exact measured runtime and a verifiedSilent flag; arbitrary local or remote playback inputs are rejected until separately implemented and reviewed. No external poster URLs; only separately reviewed local artwork, or clear title fallback. All reviewed media references must match the strict source/host/path allowlist. The three qualifying exact pairs are Cosmic Cycles 1: The Sun (639.572 s), Cosmic Cycles 4: The Moon (618.133 s), and Cosmic Cycles 7: Echoes of the Big Bang (947.012 s): 1920x1080 VP8, zero audio streams, HTTP 206 range and CORS verified. Earth as Art and Disappearing Ice remain source references because they fall below 600 seconds. Roman Space Telescope mezzanine B-roll remains reference-only pending review of recognizable-person likeness restrictions; the other three Cosmic Cycles candidates’ WebM files reportedly contain audio and must not be activated by analogy. This structural validator does not itself prove rights, playback, content classification or media silence; verify those independently before editing a curated manifest. No automatic public entry creation or family classification is available. Do not use Google sample streams or relabel existing owned clips as new episodes.

```sh
node scripts/validateWatchCatalog.mjs
node --test tests/watch-catalog-ingest.test.mjs tests/srt-to-vtt.test.mjs
```

## Captions
Convert an existing local authorized SRT, with strict bounded UTF-8 inputs, ordered valid times, cue text escaping, exact time preservation and no URL/network access:
```sh
node scripts/srt-to-vtt.mjs local-input.srt local-output.vtt
```
An existing output is retained if byte-identical; a different existing file is not overwritten. No external caption service, automatic translation or caption rights is implied.

## Candidate-only follow-up, Dec 24
The Great Train Robbery (1903) and The Italian (1915) were identified through Library of Congress provenance and Commons public-domain file metadata, but direct delivery/range verification timed out. No playback was authorized. Do not publish these or other titles until actual rights review, native dimensions, duration and audio-track status plus delivery have passed.

## Verified candidate intake run
Ran the operator-only CLI with all 12 fixed sources, 10 metadata rows per source, one page. The Dec 24 run saved 110 deduplicated archive candidates and 18 manual review references, zero failures, zero media downloads, and zero published entries. The pdcartooncollection query produced zero metadata candidates; the other 11 produced ten each. Repeating the same command produced an unchanged queue and identical SHA-256. Candidate-only intake does not establish legal rights, child-safety, HD or real playback. The private queue is retained separately; it must never be deployed as public catalog content.

## Expanded twenty-lane intake, Dec 25 UTC
The eight new targeted lanes each returned ten metadata records in a bounded GET-only run; all eight requests passed validation. Merging into the existing 110-record private queue produced 134 distinct Archive candidates (24 newly deduplicated identifiers), retaining 18 separate manual references. The 80 returned rows are not 80 distinct titles, and none is publish-approved. No media files were downloaded or published by the intake. The 20 lanes are not 20 separate provider licenses; every candidate recording, audio, specific edition and rights must be reviewed before any public addition.
