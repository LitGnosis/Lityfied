# Watch advertise page and contextual house offers — 2026-12-24
The adult-only standalone page is `public/universe/watch-advertise.html` (canonical path `/watch/advertise`). It retains the current published inquiry starting rates from `SponsorRateCard`: Network Bumper Spot $150/week, Episode & Audio Drama Integration $450/episode and Season Founding Partner $1,500/month. No new pricing, Stripe object, active advertiser, reserved inventory, audience size, impression report, placement guarantee or payment is implied. Existing sponsor one-sheet, sponsor rate card, private campaign planner and official business email remain available.

Visitors can choose the tier, prepare bounded campaign information, review the exact generated text and fixed-address email link, or download a local TXT brief. Acknowledgement is explicit. Long email URLs are rejected in favor of the complete downloadable draft. Nothing is automatically sent, charged, saved, transmitted or tracked. No hosted intake activation, VAST execution, external ad server, data collection or payment functionality is added.

## Integration
Rewrite `/watch/advertise` to `/universe/watch-advertise.html` for public GET/HEAD, respecting the existing preview write-denying gate. Preserve a canonical public URL and add the alias to sitemap/index policy only if the content is actually deployed.

Recommended page response CSP (both alias and actual file):
```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```
Keep `Referrer-Policy: no-referrer` and the restrictive permissions policy. The page also carries a static CSP meta fallback; frame-ancestors remains a response-header requirement.

On an explicitly adult Watch page only:
```html
<link rel="stylesheet" href="/universe/watch-house-offers.css">
<div data-watch-house-context="watch" hidden></div>
<script type="module" src="/universe/watch-house-offers.mjs"></script>
```
Choose the static authored context `watch`, `mindset`, `originals`, `education` or `games`. The module refuses unknown context or exact routes outside its adult allowlist. The cards are visibly labeled **House offer · Lit Gnosis / Lityfied**, with fixed existing first-party destinations (books, academy, Commercial Studio, official shop for games context). This is contextual navigation based on authored page category, not user behavior, profiles, personalized ads, hidden tracking or paid placements. No changes to family routes or any automatic ad breaks. No QR or additional asset is required to use this standalone release.

## Verification
```sh
node --test tests/watch-advertise.test.mjs
# Against isolated local site serving adult alias + exact restrictive CSP
LITYFIED_SMOKE_URL=http://127.0.0.1:4956 CHROMIUM_PATH=/path/to/chromium python tests/watch-advertise-browser.py
```
