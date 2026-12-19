# Lityfied: series catalog, Passport invites, and vertical launch

## The release boundaries
- **The Programming** is an illustrated teaser, not a completed Episode 1. Keep the original film concept/video and existing Codex story available.
- **Illusion Breaker** is the three-beat adult story (5 + 5 + 6 seconds), using existing first-party illustrations until approved production art replaces them.
- **Glowville: Lanterns of the Valley** is the three-beat all-ages story (5 + 5 + 5 seconds), in a separate Family theater with age-appropriate art, no invite links, XP, tracking, commercial calls to action, or adult media.
- Use creator-owned or cleared art and audio. *Arcane* is a painterly acting/lighting benchmark. Dragon Ball Z can inform timing and energy contrast; don't use franchise visuals, marks, music, or voice likenesses, or imply a collaboration.
- The on-site experience is a motion comic. Cropping it can make a social cut, but does not turn it into an animated episode or actual glass-shatter performance.

## Copyable Dot/Codex work order
```text
Work in LitGnosis/Lityfied. Preserve the live Watch/HLS, adult motion comics, Architect Passport, and the separately managed Lil Lit properties. Inspect the current repo and existing art first. Work within the current $0 spend limit; use no external trackers or paid services.

Maintain the Screening Network with an All view, adult Lit Gnosis Originals view, and Family view. Show actual runtimes and formats. Make adult episode deep links deterministic and safe. Send Glowville viewers to the separate family theater; do not import adult bundles, engage the Passport or put adult promotions on that page. No autoplay. The adult episodes can record one +25 completion reward per eligible episode if timed playback is actually complete; skipping to the last beat does not earn it.

Offer an opt-in adult Passport share/copy action. Grant local +50 only on successful browser share/copy completion and local +10 only for a valid welcome invite on an uncredited device/profile. Never imply a click, browser callback, copied URL or local XP proves a recipient received or opened the link. Store no invitee identities or visits on a server. Don't attach it to family content.

Validate a production build and run desktop and touch-width tests through the real catalog, including reduced motion, full timed playback, family no-storage/no-tracker checks, XP deduplication, rejected URLs, blocked storage, canceled native share, and working clipboard fallback. Keep the branch in review if actual publication isn't authorized.

Generate three distinct 9:16 cuts only from visually matching and commercially cleared material. For an unfinished pilot, say teaser or illustrated preview, not Episode 1. Use approved original voices, not unverified TTS; keep captions legible and synced. Confirm final files, channels and release permissions before posting; verify actual platform receipts and do not post duplicate cuts.
```

## Use the local preview
```sh
RAILWAY_MIGRATION_READONLY=true npm run dev -- --hostname 127.0.0.1
```
Open `http://127.0.0.1:3000/watch` (or the dev server's port). Test both Originals and Family, then test sharing from Architect Passport on a fresh adult browser profile. Profiles with blocked storage still work as readers but cannot save XP. Browser URLs with invite markers are welcome links, not proof of any referral conversion.

For vertical artwork and narration, use the matching episode JSON and Shorts pack. The other local authoring tool is [Scene Studio PR #182](https://github.com/LitGnosis/Lityfied/pull/182); do not merge it as a prerequisite to publishing these screenings.
