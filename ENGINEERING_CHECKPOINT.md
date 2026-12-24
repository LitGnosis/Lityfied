# Lityfied Studio engineering checkpoint

Date: 2026-12-24 UTC. Production branch: `migration/railway-full-lityfied-readonly-20261121`; deploy via the existing Render web service only. Protect newer work, live prices, fulfillment, private accounts, and all family routes. $0 additional spending. Never infer availability merely from files or a local build.

## Completed first
- Recovered the prior session's exact `feature/shorts-theater-20261224` and PR [#344](https://github.com/LitGnosis/Lityfied/pull/344); fixed real 240p/360p HLS quality selection/Auto and MP4 fallback. Tested actual Chromium desktop/mobile and Linux WPE WebKit direct HLS. Native Apple Safari hardware is unverified.
- Merged #344 as `03f4ca13b2cc9a820a4892fc7ce871343d52d68b`, Render `dep-dcmfoijl550s738idtn0`, live 11:05:39 UTC. Route and exact JS/HLS/VTT byte checks passed; browser production actual 240p/360p/Auto, captions and fallback passed in Chromium. WPE direct HLS passed; transition sometimes took MP4 fallback. No new media or charges.

## Combined continuation
See [DEPLOYMENT_LOG.md](DEPLOYMENT_LOG.md) for exact production receipt; [TEST_RESULTS.md](TEST_RESULTS.md) for evidence; [FEATURE_COMPLETION_MATRIX.md](FEATURE_COMPLETION_MATRIX.md) for feature provenance. Combined exact runtime commit 08ce0db2c81a15f1fca565b57e3e5a7ae13e02dc, Render dep-dcmg0ivlot8c739mct6g live 11:22:34 UTC; all eight reviewed changes merged and tested before deployment. Release only verified compatible changes.

## Subsequent catalog and private-room release — 11:53 UTC
- [#354](https://github.com/LitGnosis/Lityfied/pull/354) bounded Aura room create/join transport, [#355](https://github.com/LitGnosis/Lityfied/pull/355) ten homepage locales, [#356](https://github.com/LitGnosis/Lityfied/pull/356) adult open catalog, [#357](https://github.com/LitGnosis/Lityfied/pull/357) metadata-only Archive seeder/SRT converter, [#358](https://github.com/LitGnosis/Lityfied/pull/358) bounded private watch rooms, [#359](https://github.com/LitGnosis/Lityfied/pull/359) third Space Visuals channel, and [#360](https://github.com/LitGnosis/Lityfied/pull/360) exact approved manifest, thumbnails and CSP are deployed. Catalog runtime e05e3d3a94411c70f5d547b5c3c14806051320ea; receipt dep-dcmgcf7lot8c739nfmmg live 11:48:00 UTC.
- [#361](https://github.com/LitGnosis/Lityfied/pull/361) corrected exact enabled POST route in preview guard, without allowing unrelated API mutations. Runtime 46d4f33b6eb261472df01af797a12746b7ef8b48, Render dep-dcmgepeq1p3s73d7o98g live 11:52:58 UTC, exact tested tree 53e3b46a215d5d06baf4511b02762e3785101e7d. Both real browser seats successfully played The Borrowed Door (1.32/1.04 sec), paused and sought to 15/15 sec. Single-instance, temporary, two-seat room; no public matchmaking or streaming relay.
- Actual catalog and guide desktop/mobile playback confirmed. All 12 Archive metadata searches returned; 55 unique pending candidates and 18 manual target references; repeat run byte-identical. Only five reviewed 1080p NASA video-only titles (46m15.245s) play here; 11 Library of Congress/Blender source-only links do not embed films. No commercial or family route changes.
- Latest exact runtime passed 339 named JS/TS tests, build/typecheck, redacted secret scans, all three CI workflows, and actual production security gates. All ten language routes returned 200 (two transient proxy 503s passed on retry). Do not publish owner show's private review master as an approved release without owner quality approval.

## Current verified release — 12:00 UTC
[#362](https://github.com/LitGnosis/Lityfied/pull/362) added the verified Watch Together discovery link, reviewed catalog canonical/sitemap/AI discovery references, and seven current engineering reports. Runtime commit 721528980aa5ec4e26b40dfbe19300f772f8e1e0; Render dep-dcmgi6rl550s738kt0vg live 12:00:17 UTC; exact tree 7836321f4825dbcb8e2f4ee1b37fb45d32c63de8. All 339 named tests, build/typecheck, security browser checks and all three CI workflows green. Six live assets matched exactly; party status available; guide three channels; no new costs. This checkpoint update is documentation-only; no runtime deployment required.

## Adult monetization release — 12:26 UTC
PRs #364–#369 merged. Runtime commit 34e11e5641625f6086dbcb65b9af9ca6b5d3863b; Render receipt dep-dcmguie8bjmc7388svug live 12:26:37 UTC. Exact tested tree c9cff3af1ab9a74ac35172be76fb929b57c3fdb2. See [adult monetization release](docs/WATCH_MONETIZATION_RELEASE.md) and [test results](TEST_RESULTS.md).
- Three active channels retained; real HLS low-resolution variants, UTC drift/visibility reconnect and rollover handling preserved/improved. Five playable silent NASA videos plus nineteen official source-only references; no candidate auto-publication.
- Actual adult /watch/advertise route, browsing house offers, optional QR codes and consented non-interrupting house-card policy. Actual desktop and mobile Chromium sponsor draft/download, opt-in toggle/clear, QR/TV and isolated family route passed with no external requests. Root ads.txt/app-ads.txt reserve no authorized sellers, not live ad delivery. Actual live unseeded film produced first static offer after 90.45 eligible seconds; next threshold 570.45; no interruption and local consent clear passed.
- Local staged SQL candidate remains inactive and unapplied; no account merge or ad network claimed. Preserve existing sponsor rates, pricing, Stripe and family boundaries.

## Resume
Read the latest production commit and Render receipt before editing. Re-run the actual test entry points below, not only static UI inspections. For blocked hosted accounts, intake and settlement, recover authorized private DB identity and restricted roles first; never open public DB access or repurpose other apps' credentials. Add new content only once owner-approved and rights/delivery information verified. See [REMAINING_BLOCKERS.md](REMAINING_BLOCKERS.md).

```sh
node --import tsx --test tests/*.test.cjs tests/*.test.mjs tests/*.test.ts
node --test scripts/*.test.cjs scripts/*.test.mjs
node scripts/screening-filters-smoke.cjs
node scripts/screening-watchlist-smoke.cjs
node scripts/live-guide-smoke.cjs
npx next typegen && npm run typecheck
npm run build
node scripts/redacted-secret-scan.cjs --head
```

## Animation Creator Studio — 2026-12-24
- Component PRs [#371–#376](https://github.com/LitGnosis/Lityfied/pulls?q=is%3Apr+anime) plus integrated [#377](https://github.com/LitGnosis/Lityfied/pull/377). Runtime `b445371e24be1042bb52d1d6ec341ff463b67109`, Render `dep-dcmi4nflk1mc738ofdi0` (13:47:56 UTC). Production route and all six module/CSS byte matches, three adult navigation links, family isolation, and desktop/mobile Chromium real local editing and both exports passed.
- New adult-only [local Anime & Motion Workspace](https://lityfied.com/watch/studio/create): five original cast placeholders, four scene worlds, WebGL2 cel/painterly/clean shaders with Canvas fallback, real animation, split panels, dialogue bubbles and effects. Rights-gated transparent PNG/JPEG/WebP locker with chroma/luma key; consented IndexedDB save and autosave, JSON imports and downloads, authored VTT, local-only speech preview where installed.
- Real MediaRecorder export up to 60 seconds per project with authorized supplied local audio or explicit silent mode; optional nonmusical effects. No automatic speech capture, model inference or AI music. MP4/WebM depends on browser; native WebM verified; not a feature-film cloud generator. No watermarks.
- Private 45.553-second project demo using existing owner narration and custom owner cast cutouts rendered in local production build; output VP9+Opus 960×540, 45.57s decoded, peak -2.7dB, converted H.264/AAC MP4 24fps for mobile-sharing review. No private film assets published or transferred to website. Separate authored VTT file.
- PGlite candidate verified two-account draft and template isolation, immutable pending review submissions, no production application/migration; hosted upload/range serving/publishing and authenticated account sync remain off. Original streaming, catalog, billing, and family guardrails unchanged. No new subscriptions, usage charges, or real test payments.
