# Deployment log (UTC)

| PR / milestone | Merged runtime commit | Render receipt | Verified |
|---|---|---|---|
| #343 previous session EPG+TV discovery | e4112eb38f1489764ce2ad0437e8aa8b48206be7 | dep-dcmfeo2vcj2c739anevg | Live 10:44:31, 266 named suite baseline independently reproduced |
| #344 Shorts quality recovery | 03f4ca13b2cc9a820a4892fc7ce871343d52d68b | dep-dcmfoijl550s738idtn0 | Live 11:05:39; actual Chromium/WPE direct HLS with fallback and caption tests |
| #345–#352 combined continuation | 08ce0db2c81a15f1fca565b57e3e5a7ae13e02dc | dep-dcmg0ivlot8c739mct6g | Live 11:22:34; tested tree ff2e569524412331f4316b0011c715c3674b1abd exact remote match; actual route hashes + browser tests |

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
