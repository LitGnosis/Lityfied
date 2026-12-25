# Deployment log (UTC)

| PR / milestone | Merged runtime commit | Render receipt | Verified |
|---|---|---|---|
| #343 previous session EPG+TV discovery | e4112eb38f1489764ce2ad0437e8aa8b48206be7 | dep-dcmfeo2vcj2c739anevg | Live 10:44:31, 266 named suite baseline independently reproduced |
| #344 Shorts quality recovery | 03f4ca13b2cc9a820a4892fc7ce871343d52d68b | dep-dcmfoijl550s738idtn0 | Live 11:05:39; actual Chromium/WPE direct HLS with fallback and caption tests |
| #345–#352 combined continuation | 08ce0db2c81a15f1fca565b57e3e5a7ae13e02dc | dep-dcmg0ivlot8c739mct6g | Live 11:22:34; tested tree ff2e569524412331f4316b0011c715c3674b1abd exact remote match; actual route hashes + browser tests |
| #354–#360 catalog, locales, private-room candidate | e05e3d3a94411c70f5d547b5c3c14806051320ea | dep-dcmgcf7lot8c739nfmmg | Live 11:48:00; desktop/mobile catalog and real live space channel decoded; 337 named tests; party initial read-only 403 caught |
| #361 exact party middleware fix | 46d4f33b6eb261472df01af797a12746b7ef8b48 | dep-dcmgepeq1p3s73d7o98g | Live 11:52:58; exact tested tree 53e3b46a215d5d06baf4511b02762e3785101e7d; 339 tests, actual two-seat sync, unrelated mutations 403 |
| #362 verified discovery + continuity reports | 721528980aa5ec4e26b40dfbe19300f772f8e1e0 | dep-dcmgi6rl550s738kt0vg | Live 12:00:17; exact tree 7836321f4825dbcb8e2f4ee1b37fb45d32c63de8, all three CI checks green and six live assets exact; party enabled; guide three channels |
| #364–#369 verified adult monetization | 34e11e5641625f6086dbcb65b9af9ca6b5d3863b | dep-dcmguie8bjmc7388svug | Live 12:26:37; exact tree c9cff3af1ab9a74ac35172be76fb929b57c3fdb2; 355 tests, all CI; 12 exact live assets, real desktop/mobile sponsor draft, local opt-in and adult QR verified; actual 90.45s live card threshold |

Combined merge sequence (all separate PRs, no production changes between except merges; runtime deployed once):
- [#345](https://github.com/LitGnosis/Lityfied/pull/345): 94ca6b4a77c764d4a5d30b2203a26c60289ed9ce — local creator review.
- [#346](https://github.com/LitGnosis/Lityfied/pull/346): a8e1ec1c29e550f611adc79763149bb5655ed99f — sponsor planning and local preview.
- [#347](https://github.com/LitGnosis/Lityfied/pull/347): 1259283df5e2bda725ff20c4b7fd251c0ab951d0 — recent adult arcade and hotkeys.
- [#348](https://github.com/LitGnosis/Lityfied/pull/348): c89cd079758bde77bc1f44f49a53939ad542fa73 — kickoff packet and staged transaction fixture.
- [#349](https://github.com/LitGnosis/Lityfied/pull/349): b0428170a545865027d6dee29bc9017c54471a5e — channel surfer, reminders, local follows.
- [#350](https://github.com/LitGnosis/Lityfied/pull/350): f1ae6744fab569beb8f128c1a6473608dd602802 — public discovery and scoped CSP, private planners.
- [#352](https://github.com/LitGnosis/Lityfied/pull/352): 304e2c75a0de324afc5192542ac6ec0d97632075 — Watch opt-in recent history and stale test repair.
- [#351](https://github.com/LitGnosis/Lityfied/pull/351): 08ce0db2c81a15f1fca565b57e3e5a7ae13e02dc — Shorts swipe, local resume and honest freeze recovery.

Verified public production routes: [Watch](https://lityfied.com/watch), [Live guide](https://lityfied.com/watch/live), [TV](https://lityfied.com/watch/tv), [Shorts](https://lityfied.com/watch/shorts), [Arcade](https://lityfied.com/arcade), [Creator review](https://lityfied.com/universe/creator-review.html), [Sponsor planning](https://lityfied.com/corporate/sponsor-campaign.html), [Commercial Studio](https://lityfied.com/commercial-studio.html), [Guild](https://lityfied.com/guild), [Rights](https://lityfied.com/rights), [Invest](https://lityfied.com/invest), [Family storybook](https://lityfied.com/watch/kids), [Guide JSON](https://lityfied.com/api/watch/live/guide), [TV discovery JSON](https://lityfied.com/api/watch/tv-feed.json). The family storybook is not an adult stream or separate linear channel.

Rollback baseline: prior runtime commit 03f4ca13b2cc9a820a4892fc7ce871343d52d68b with successful prior receipt; preserve pending customer and private DB data. If actual regression, revert only affected release changes or use existing Render rollback to a verified commit, not broad DB restore. Do not modify payment settings or live credentials.

Subsequent verified routes: [Open catalog](https://lityfied.com/watch/open-catalog), [Space guide](https://lityfied.com/watch/live?channel=space), [Private Watch Party](https://lityfied.com/watch/party). Existing Render instance retained; only scoped party enable flag added without replacing any existing configuration. Rollback target if party issue: disable the party flag, or revert narrowly to the prior verified runtime; do not weaken preview guard. No extra spending.

Adult offer discovery: [Sponsor inquiry](https://lityfied.com/watch/advertise), [Watch](https://lityfied.com/watch), [TV mode](https://lityfied.com/watch/tv), [Open catalog](https://lityfied.com/watch/open-catalog), [Ads.txt](https://lityfied.com/ads.txt). The last is an explicit no-seller declaration. No new payment amounts or actual ad delivery activated. Rollback to prior verified runtime 721528980aa5ec4e26b40dfbe19300f772f8e1e0 if critical regression, narrowly preserve customer/account data.

## Anime and Motion Workspace
| PR / milestone | Merged runtime commit | Render receipt | Verified |
|---|---|---|---|
| #371–#377 | b445371e24be1042bb52d1d6ec341ff463b67109 | dep-dcmi4nflk1mc738ofdi0 | 13:47:56 UTC; Production route and all six module/CSS byte matches, three adult navigation links, family isolation, and desktop/mobile Chromium real local editing and both exports passed. |

## Arcade/Watch unified production quality
| PR / milestone | Merged runtime commit | Render receipt | Verified |
|---|---|---|---|
| #379–#385 | a9c547fc0464f84aa9a877e6aee21fd74050f084 | dep-dcmihbe1egvs73eiv44g | 14:14:54 UTC; Live desktop/mobile all five game routes, WebGL2 and 2D switches, restart, isolated family hints, actual HLS resolution/fallback, guide/TV-feed three active lanes, 206 range, 16 exact deployed asset matches, and real production two-browser private duel including invite/unauthorized seat/disconnect rejection passed. |

## Native Watch app / native theater
| PR / milestone | Merged runtime commit | Render receipt | Verified |
|---|---|---|---|
| #387–#393 | 0a0dd12b6c71b073fd0fc12ab6d251ce852f5a08 | dep-dcmiqubrjlhs73c1s93g | 14:35:34 UTC; Live desktop and mobile app, actual theater HLS, local consent, exact 14 deployed asset matches, three real EPG channels after proxy warm-up, and five direct title media metadata/CSP verified. One cold cloud proxy fetch took 3.25s and hit the conservative 2.5s timeout; fallback link worked and warm requests 141–192ms displayed the actual row. |

## Owner-requested title withdrawal, December 24
- PR #394 c2b0968b4dc3ea534728439e8b4e94601b21073d; Render dep-dcmj6r4s728c7393o10g: live 15:00:58 UTC. Former episode title/media/captions/poster return 410/noindex. Home, Watch, live guide, kids, MRSS, sitemaps, slate, hero/rails and revised captions verified; MP4 and poster exact new bytes.

## December 24, verified production release #398
Runtime b8d3e5177bb4f12fa3c92a8841597b959ea2337b; existing Render service deploy dep-dcmjicdckfvc73fbbiig live at 15:25:32 UTC. All three required CI workflows successful; 398 named regression tests passed. Actual desktop and mobile-emulated Chromium on https://lityfied.com/watch displayed three HD silent NASA titles and the one UTC-synchronized Lityfied Space Visuals schedule, and the Moon video decoded/played at 1920x1080, 618.133 seconds. A cold guide request initially fell back, then direct warmed desktop/mobile verification succeeded; NASA availability remains source/network dependent. Public Guide/MRSS/creator/Cut/arcade/family routes HTTP 200, 3-item feed and one active source guide; old short title and media URLs returned 410/noindex, official brand ident HTTP 200 and removed procedural jingle module HTTP 404. Legacy private loopback tests still exercise actual HLS and Shorts assets without exposing retired programs. Three component PRs #395–397 closed as integrated, not separately deployed. No changes to live Stripe pricing, payouts, customer data, or family advertising. Additional spending $0. The private 60-minute review failed motion-quality QA; premium animation generation, 6 active live channels, hosted accounts, global rankings and paid ad network delivery are not certified.

### Streaming-first apex candidate, Dec 24
PR #400 merged as 7b3b6ce5184a5d7dc956046131b83c2a34af0ea8; Render dep-dcmmah3l550s73968au0 live 2026-12-24 18:33:27Z. Verified apex HTTP 200 and release header, /studio-home HTTP 200, desktop/mobile real program guide and successful 1920×1080 Moon poster-initiated playback (618.133 seconds, silent by source). All 398 existing tests, production build, TypeScript, browser and secret scan checks green. $0 additional spend. Existing corporate homepage remains reachable via /studio-home; billing, dependencies and media inventory unchanged.

### Reference-matched homepage visual polish: verified live
PR #402 merged 87510b29fb889cf80aa3cfe39da2fbb2e0474456; Render dep-dcmntbcipgvc739qbfm0 live 2026-12-24 20:21:52Z. All CI checks passed. Live mobile and desktop verified: loaded owned brand art (1440×810), all three NASA source covers (960×540), start-watching navigation, one synchronized UTC channel (desktop successful on retry), mobile poster playback at 1920×1080 with exact 618.133-second silent-source duration. No new content, account/billing changes or costs.

### 2026-12-24 20:45:52 UTC — Gaming portfolio
- PR: https://github.com/LitGnosis/Lityfied/pull/404
- Commit: 96cdbec37b6006f0a0ed2c1a9990a6b3237a7e3f
- Render: dep-dcmo8hkipgvc739rsc3g (live).
- Live: https://lityfied.com/gaming and https://lityfied.com/invest; demo and title-specific licensing links checked.
- Regression: 398 passed; all three checks green; live desktop/mobile gameplay passed. $0 additional spend, no Stripe changes.

### Space Visuals public-domain accompaniments — verified live Dec 24
- PR: https://github.com/LitGnosis/Lityfied/pull/406
- Commit: 8a1077437c6ec6d035a5c24ecd736ba7c63e047d
- Render: dep-dcmqhl8ae00c739jlljg live 2026-12-24 23:21:42 UTC.
- Live: https://lityfied.com/watch, /watch/live, /watch/tv and /watch/open-catalog; three distinct credited piano tracks.
- 398 tests and all CI passed; all 3 served audio SHA-256 matched; actual 1080p stream and soundtrack playback passed on desktop/mobile Chromium. $0 additional spend.

### Premier entertainment home and Watch — verified live Dec 24
- PR: https://github.com/LitGnosis/Lityfied/pull/407
- Commit: 22c4c7c9564ef7c760385a92d6a1c1cdf24f5c66
- Render: dep-dcmqpi7b9u1s73ea4r5g live 2026-12-24 23:38:32 UTC.
- Live: https://lityfied.com and https://lityfied.com/watch; four actual desktop/mobile layout checks and three video/soundtrack checks passed, with honest UTC fallback during occasional slow response.
- Final CI checks 51686869931, 51686869903, 51686869870 all succeeded. 398/398 tests. $0 new spend, no Stripe or family changes.

### Lityfied Motion — verified live Dec 24 Central
- PR https://github.com/LitGnosis/Lityfied/pull/409; merge 085083a5dd257c7e7e1f57976b4bad0824613604.
- Render dep-dcmrjv4s728c73c7hg5g live 2026-12-25 00:34:53 UTC.
- Live https://lityfied.com/creator-lab/wan-demo.html and /creator-lab/motion-bridge.html; adult Creator Lab and Cut entry links verified desktop/mobile.
- Actual free provider generated and downloaded third real clip from the production mobile-browser page. All 404 tests and three CI workflows green; $0, no Stripe or child-route change.

- 2026-12-25 01:39:20 UTC: Story Director PR #411, merge 869fc3ae6c46b3e84e1a53bef57b85a6344400d8, Render dep-dcmsi5ss728c73cav560 live. Verified https://lityfied.com/creator-lab/story-director.html on desktop and mobile, 407 local checks and three green CI workflows. No cost, billing, or child-route changes.
