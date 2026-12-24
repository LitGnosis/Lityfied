# Local campaign and reusable brand kit
Adult-only /creator-lab/campaign-kit.html supplements the existing commercial proposal and milestone planner, not another purchase or paid route. Link from adult AI Studio/Creator Lab next to Commercial planner. Distinct brand kit schema lityfied-brand-kit/v1; campaign planning-only JSON lityfied-campaign-draft/v1. No hosted lead record, quote, invoice, payment, ad network or account integration. URL as validated public HTTP(S) label only, no credentials/query/fragment/port. Pasted plaintext og:title/og:description/og:url only; reject HTML, unexpected fields and duplicates. No fetch, DOM parsing or live metadata verification. Enter and review approved product facts and current optional currency price; review checkbox required before draft/export. Three deterministic editable structures (feature introduction, audience relevance, product story); no invented urgency, testimonials, performance claims or discounts. Media use and claims remain subject to separate publication review.

Exact header for this adult document only: Content-Security-Policy default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'. Permissions-Policy camera=(), microphone=(), geolocation=(), payment=(); no-referrer; no-store; noindex,nofollow. Do not change family routes. Files explicit local download; no storage or egress.

QA: node --test scripts/campaign-brand.test.mjs; CHROMIUM_PATH=/path/to/chromium python scripts/campaign-brand-browser-smoke.py


## December 24 — brand-color handoff and multi-slide export

The carousel imports supported primary and secondary hex colors from a local brand kit or campaign draft and applies them as an exact color stripe and design accent on a legible dark derived palette. The color values survive portable project save/restore; legacy v1 projects without these optional values continue to load. Users may edit or remove the custom colors. No image fetching or browser storage.

With 5–7 completed slides and confirmed rights, the carousel assembles native PNGs sequentially, then packages them into a standards-compatible stored ZIP (CRC32 and central directory) with a 32 MiB PNG payload cap. It aborts as a whole on a failed slide or oversized pack; individual exports remain available. Every output retains native aspect and no added watermark. Blank slides cannot be batch-exported. No new servers, subscriptions, APIs, or payment changes.
