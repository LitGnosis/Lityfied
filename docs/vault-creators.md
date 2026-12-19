# Adult Vault and partnership intake

The adult hub is `/vault-creators.html`. It links to the established publisher’s books, free interactive workbook and merchandise storefront, the Creator Lab, and the Studio & Licensing portal. No purchases, new account, checkout modifications, or lead gate have been added. The book catalog links to the publisher’s existing retailer index; individual Amazon/Lulu listings and their checkout were not tested or changed.

## Verified existing reading and shopping destinations

Authorized, non-transactional HTTP GETs confirmed these public destinations returned 200 with matching titles during this review:

- `https://litgnosis.com/books.html` — Lit Gnosis Books; it links to the publisher’s existing retailer index.
- `https://litgnosis.com/vault.html` — The L.I.T. Transformation Workbook; the public interactive exercises are on the page. It already offers Print / Save as PDF and locally exporting responses. Do not treat its separate member Guest Pass form as a workbook lead capture or operate that form for a release test.
- `https://lit-gnosis.printify.me/products` — All Products, Lit Gnosis. This is the already-public storefront, not a new Lityfied digital offer.

`public/config/monetization.js` holds the exact destinations. Unknown keys, lookalike hosts, extra path/query/fragment elements and injected credentials fail closed. The hard-linked book and Studio & Licensing routes work without JavaScript. The extra merchandise and workbook anchors use the validated config.

## Preview-only payment hooks

Gumroad/pay-what-you-want, Itch.io, Fourthwall and Printful merchandise, Ko-fi, and Stripe stay `released: false` with an empty URL. No independently verified, owner-approved destination was supplied for a new offer. The validator checks an exact key, HTTPS, native host/path pattern, non-test checkout, and explicit release flag. It does not prove ownership, pricing, rights, fulfillment, service readiness, or safety of a provider-side redirect. No provider or Render settings were read or changed to make an activation.

## Inquiry routes and delivery

- **Studio & Licensing** (`/studio-licensing`) stays static, with no form or client scripts. Its button opens a draft in the visitor’s email app; the existing public address is visible and selectable without an email app. The unchanged press deck grants no rights, contract, booking, or order.
- **Licensing** (`/licensing`) retains the existing six-language email drafts and optional adult professional form. **Investor / Corporate Development** (`/invest`) stays email-only; investor is not an accepted online inquiry kind, and this is not a securities offering or donation intake. On both pages, a supported clipboard can copy the public address without sending anything.
- A signed-out GET of `https://lityfied.com/api/inquiries` returned `{"enabled":false}` in this review. This is capability evidence, not the reason or evidence that a particular secret is missing; provider settings were not inspected. The hosted form is not activated. There was no real online form test submission or external email delivery.
- The existing endpoint requires enabled `ENABLE_LITYFIED_INQUIRIES=true`, `LITYFIED_INQUIRY_DATABASE_URL`, and a `LITYFIED_INQUIRY_DEDUP_SECRET` of at least 32 characters, and deployed intake database procedures. Optional `ENABLE_LITYFIED_INQUIRY_ACK=true` permits explicit opt-in to one acknowledgment; an actual email still needs the separately authorized dispatcher. No incoming provider webhook is necessary for this public GET, and no new webhook or enrollment is added.
- Only HTTP 202 with the exact body status `received_for_review` is a queue receipt. That is not email delivery, accepted partnership, investment, license, booking, or availability. Unexpected, unavailable, throttled or invalid responses never surface a successful receipt. The existing consent, adult representation and localized prompts remain in place. Browser verification uses same-origin fixture responses only.
- The unrelated legacy checkout remains separate. Reference key names, not configuration status: `LEGACY_COMMERCE_ENABLED`, `LG_STRIPE_SECRET_KEY` (legacy alias `STRIPE_SECRET_KEY_`), `STRIPE_WEBHOOK_SECRET`, `LG_DATABASE_URL`, `NEXT_PUBLIC_SITE_URL`, plus the existing fulfillment settings `RESEND_API_KEY`, `EMAIL_FROM`, `FULFILLMENT_NOTIFY_EMAIL`, `DIGITAL_DOWNLOAD_URLS` and `CRON_SECRET`. This work does not activate or touch any of those settings; do not test against a live payment account.

## Future Passport storage adapter (not activated)

Browser-local Passport remains the default. A future authenticated adapter should accept only allowlisted action IDs, have versioned progress `read()` and idempotent `record(actionId)` operations, and report unavailable/error distinctly; keep rank/score server-derived if synced. Do not store contact data or secrets in browser progress, treat browser XP as proof of an identity/entitlement, mix child and adult data, or silently claim local proof has cross-device authenticity. Any opt-in import of local progress must dedupe, show which actions were accepted, and preserve local operation when service is disabled. Cross-device accounts, sync and paid entitlements are outside this release.
