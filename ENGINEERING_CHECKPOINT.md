# Lityfied Studio engineering checkpoint

Date: 2026-12-24 UTC. Production branch: `migration/railway-full-lityfied-readonly-20261121`; deploy via the existing Render web service only. Protect newer work, live prices, fulfillment, private accounts, and all family routes. $0 additional spending. Never infer availability merely from files or a local build.

## Completed first
- Recovered the prior session's exact `feature/shorts-theater-20261224` and PR [#344](https://github.com/LitGnosis/Lityfied/pull/344); fixed real 240p/360p HLS quality selection/Auto and MP4 fallback. Tested actual Chromium desktop/mobile and Linux WPE WebKit direct HLS. Native Apple Safari hardware is unverified.
- Merged #344 as `03f4ca13b2cc9a820a4892fc7ce871343d52d68b`, Render `dep-dcmfoijl550s738idtn0`, live 11:05:39 UTC. Route and exact JS/HLS/VTT byte checks passed; browser production actual 240p/360p/Auto, captions and fallback passed in Chromium. WPE direct HLS passed; transition sometimes took MP4 fallback. No new media or charges.

## Combined continuation
See [DEPLOYMENT_LOG.md](DEPLOYMENT_LOG.md) for exact production receipt; [TEST_RESULTS.md](TEST_RESULTS.md) for evidence; [FEATURE_COMPLETION_MATRIX.md](FEATURE_COMPLETION_MATRIX.md) for feature provenance. Combined exact runtime commit 08ce0db2c81a15f1fca565b57e3e5a7ae13e02dc, Render dep-dcmg0ivlot8c739mct6g live 11:22:34 UTC; all eight reviewed changes merged and tested before deployment. Release only verified compatible changes.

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
