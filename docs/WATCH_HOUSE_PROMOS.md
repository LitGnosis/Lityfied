# Adult on-demand Watch: optional first-party static house card
This is an opt-in, first-party **static promotional card**, not a 15-second narrated ad, paid impression, VAST player, ad marketplace, audience analytics product, or sponsor delivery promise. It does not pause, replace, seek, autoplay, or otherwise mutate the film player. A user can dismiss it immediately; playback continues.

## Scope
Install the two external first-party asset references in the canonical adult Watch theater only:
```
<link rel="stylesheet" href="/universe/watch-promo.css">
<script type="module" src="/universe/watch-promo.js"></script>
```
The module additionally guards the exact /watch or /universe/tv.html paths and the incumbent #lityfied-tv + #lityfied-tv-player + #lityfied-tv-direct controls. It does not attach to Shorts, Live, TV mode, family routes, external media or the separate featured player. The three eligible exact first-party public released film sources are The Programming Episode 01, The Borrowed Door, and Vespera and the Seventh Window. In adaptive Borrowed Door playback, the exact known first-party manifest and selected theater direct link are required; unknown, external, preview/ident/family or arbitrary object URLs do not count. No paid services, tracking tags, third-party scripts, audio, video or visual assets are added.

The static card is plain first-party studio copy, rotating two explicit first-party offers linking only to /books and /watch/advertise. It does not use any third-party logo or customer footage and does not promise results, reach, inventory or earnings. No eligible approved narrated 15-second ad creative was identified within this scoped release; there is no fabricated video impression.

## Grace, frequency and consent
OFF by default. Count only after explicit enablement and only the adult theater in this tab. At least half the eligible player must be within the visible viewport, document visible, actual video playing with valid ready state and media-time progress. Increment uses the smaller of bounded real elapsed time and observed media progression adjusted for playback rate. Pause, seek, stall, hidden/offscreen, source/rate switch and large clock gaps do not accrue time retroactively.

First opportunity at 90 **actual eligible seconds watched**. Every offer then advances the next eligible threshold by 480 additional watched seconds. Reloading the same tab does not reset the cap while consented, and dismissal does not reset the cap. If a card is already open, do not create another. If no eligible source or visibility is available, fail quiet. The cap is per-tab, not per-person or multi-device. Browser tampering is possible; this is not billing/anti-fraud infrastructure.

One sessionStorage key only after consent, containing version, consent, cumulative eligible seconds, next threshold, number of cards offered, card views and card-link clicks. No title identifiers, room tokens, URLs, account identifiers, PII, cookies, timestamp history, network analytics or tracking. A view is one card >=50% intersecting visible browser viewport, while document visible (not proof of human attention); a click is one trusted activation of the first-party CTA per offered card. These are explicitly unverified local counts, not video impressions, reach or sale statistics. Disabling clears this single key and card. If storage fails, cards stop and the user can watch normally.

## Verification
`node --test tests/watch-promo.test.mjs`: exact released source eligibility, actual elapsed/media delta rule, 90 seconds first grace and full 480 seconds next threshold, separate offered/view/click counts, defensive storage parsing.

`CHROMIUM_PATH=/path/to/chromium python scripts/watch-promo-browser.py`: local fixture uses exact production theater HTML/JS and redirect /watch. It substitutes a silent synthetic 225-second navy video solely for private browser testing; no program or promo content is generated or deployed. Browser 390px touch and 1440px desktop verified initial off, explicit opt-in, actual eligible playback time increments, pause/seek and offscreen behavior, seeded-near-policy-boundary actual playback trigger, visible card view, trusted direct click, dismissal without interruption, persisted 480-second threshold across reload, family route guard and clear. Storage denial fails closed. The full 90/480-second arithmetic is verified with pure clock tests; browser uses a seeded near-boundary test to keep it short. No claim of watching hours, production audience traffic or actual paid ad delivery.
