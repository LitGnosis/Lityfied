# Lityfied production-master release
This release combines the local Scene Studio from #182 with the screening catalog, adult invite actions and separate Glowville from #183. It does not contain finished new Vespera art, recorded performers, a final premiere export, or new paid offers.

## Local creator entry
```sh
LITYFIED_LOCAL_SCENE_EDITOR=true RAILWAY_MIGRATION_READONLY=true npm run dev -- --hostname 127.0.0.1
```
Open `http://127.0.0.1:3000/studio-editor`. The editor, script files, and local Creator Lab entry need this explicit flag and a loopback host; public requests receive 404. Keep it disabled in production. The single-file editor can also run offline without a running server:
```sh
node scripts/build-scene-studio-offline.cjs ../Lityfied-Production-Scene-Studio.html
```
In the editor, drop original layers and a voice WAV/MP3/OGG plus an optional score. Turn on **Sound** and play the cut. Add timed caption cues relative to each beat. Select **Vertical 9:16** to compose a Shorts crop; it is a preview, not an encoder or upload. The portable build never fetches registered media paths; load local preview files again after reopening a saved project. Browser storage doesn't carry across devices.

## Register finished media, not just filenames
- Proposed art slots are listed in [The Programming](../public/media/episodes/the-programming/README.md), [Illusion Breaker](../public/media/episodes/illusion-breaker/README.md), and [Glowville](../public/media/episodes/glowville/README.md).
- The close-up goes in `public/media/episodes/the-programming/vespera-closeup.webp`. Same-canvas supplemental slots include `citadel-bg.webp`, `illumination-core.webp`, and `lantern-gate.webp`. These are reserved paths, not existing master art.
- Use [approved voice filenames](../public/media/audio/README.md), including `public/media/audio/vespera-train-vespera-you-had-the-door.mp3`; the train excerpt is a workprint for *The World That Lied*, not a replacement for the existing *The Programming* teaser.
- Use the [approved adult edition registry](../public/media/episodes/README.md) with matching dimensions, native audio duration, non-sensitive rights/quality receipts and timed cues. The release registry is intentionally empty without approved assets. Missing or rejected tracks do not break the existing illustrated version. The adult manifest must never be loaded on the family page.
- The [offline voice and art guide](../pipeline/VOICE_AND_ART_LOCAL_GUIDE.md) covers private synthetic auditions, responsive alpha-preserving sizes and ComfyUI job templates. No cloud GPU allowance, downloaded model rights, finished voice or generated original art is promised. Use actual performer permission and inspect the final export.

## Activate only verified provider links
- Existing book and workbook access is preserved. Shop navigation opens the first-party shop. Retailer options remain explicitly labeled on the publisher store. Optional offers in `public/config/monetization.js` use `providerOffers.<key>.url` plus explicit `.released=true`: keys `gumroadPwyw`, `itch`, `fourthwallMerch`, `printfulMerch`, `kofi`, `stripe`. Keep them disabled until exact sender/merchant ownership, pricing, checkout, fulfillment, and activation are approved and verified; no live charge is needed to inspect a public page. Add no payment secret to client code or chat.
- Studio & Licensing and Investor retain the existing email handoff; opening a mail app or copying an address is not submitting a form. The adult Licensing intake gateway is `/api/inquiries`. Required server keys: `ENABLE_LITYFIED_INQUIRIES=true`, `LITYFIED_INQUIRY_DATABASE_URL`, `LITYFIED_INQUIRY_DEDUP_SECRET` (32+ characters), and the intake database procedures. Optional acknowledgment uses `ENABLE_LITYFIED_INQUIRY_ACK=true` plus the existing authorized dispatcher. Verify a real provider receipt separately from visual/mocked tests. See [current finance/intake details](vault-creators.md).
- Ad sales and sponsor slots remain inactive. No verified sponsorship destination, live checkout, lead receipt, or collected payment is included. The Passport retains local-only progression; see the future authenticated storage contract in the finance/intake notes.

## Required release checks
1. Build from the exact unified commit; run scene schema, intake and local pipeline tests.
2. In fresh profiles at desktop and mobile width, verify theater navigation and proof of actual timed XP; validate opt-in voice/score, failure fallback, and cues using isolated synthetic fixtures. On the Family page verify zero adult scripts, ads, tracking or writes to storage.
3. Verify local editor resolves only with loopback and the flag, and public routes remain 404. Inspect the checkout and intake flow non-transactionally; don't submit to a real recipient or create a live charge as QA.
4. Deploy only to the existing hosting service with an approved branch. After deploy confirm exact commit, site health, relevant pages and continued 404s. Report a content premiere only once its exact art, performance, captions, rights and web delivery pass inspection.

## Current two-site launch checklist

- **Studio:** `lityfied.com` retains Watch, the original illustrated theater, Universe Arcade, the first-party shop, and studio partnerships. Existing timed playback is not a live simulcast. The separate FFmpeg loop builds a finite four-hour VOD file and HLS package; broadcast ingest, live channels, paid episodes, and final art/narration require separate verification.
- **Publisher:** `litgnosis.com` retains the direct branded bag, trade planner, quiz, and publishing catalog. Shoppers can choose a labeled retailer when native payment is unavailable. The websites share intentionally cross-linked entry points and brand standards, not DNS or payment state. Do not switch hosting or force a shared service worker across origins.
- **Books and market links:** `public/config/live-endpoints.js` contains planned edition/format destinations, channel URL allowlists, approved partner-kit flags, and official public resources. Exact independently verified print and listening editions are listed separately from planned formats. New digital bundles need end-to-end fulfillment verification, not the presence of a purchase link. `public/config/monetization.js` governs optional seller links.
- **Wholesale and fulfillment:** Keep stockist estimates nonbinding. Verify actual seller approval, unit costs, returns, terms, ship regions, labeled product availability and test fulfillment before publishing Faire, volume benefits, new pricing/territory discounts or private-label guarantees. Packaging art is not supplier approval.
- **PWA, referral and signup:** Preserve per-origin service worker scope and the free reader tracker as an unconditional resource. Do not publish a prize/entry claim, forced subscription, offer of commissions, or unverified ESP webhook; do not handle application or email data in public config. No family views import the adult tracker, analytics, commerce, opt-in or invite components.
- **Private discovery:** The approved schedule is 11:00 and 23:00 America/Chicago. Public GitHub workflow logs source counts only and requires placement on the default branch to run on cron. Retain the existing private scheduler for outreach drafts; do not run two schedulers, expose contacts, enable bulk mail, or check in private output.
