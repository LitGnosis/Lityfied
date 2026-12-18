# Lityfied Phase 3: Stripe sandbox review
This is a test integration, disabled unless the dedicated feature gate and test configuration are present. Do not run it on a live service or with a live key. No inventory, shipping, digital delivery, app email, tax collection, or payment fulfillment is implemented or claimed. Every price and payment-provider setup item remains operator-controlled.

## Review environment
- Use a separate Stripe Sandbox, isolated Neon credentials for the `lityfied_sandbox` database, and the separate sandbox Passport auth project. Use the hosting secret store and never put keys, bearer tokens, customer emails, or signing secrets in GitHub, chat, preview source, or fixture output.
- Set `LITYFIED_SANDBOX_ENABLED=true`, `LITYFIED_SANDBOX_ORIGIN` (exactly match the browser origin; approved sandbox HTTPS only outside local development), `LITYFIED_SANDBOX_DATABASE_URL`, and the Sandbox Passport auth variables. Apply `db/lityfied-sandbox.sql` only to the isolated database. Use the worker role with only the required schema and table read/write privileges.
- Set `LITYFIED_SANDBOX_STRIPE_KEY` to a Sandbox restricted API key (test prefix) with Prices read, Checkout Sessions read/write, and Subscriptions read; an isolated test secret key is also accepted but grants broader permissions. The Stripe client pins the stable [2026-12-16.endive version](https://docs.stripe.com/changelog#2026-12-16-endive). Use a separate, random, stable 32+ character value for `LITYFIED_SANDBOX_STRIPE_BINDING_SECRET`; rotating this intentionally invalidates previous app-owned subscription metadata unless a controlled migration is designed. Do not repurpose a production key.
- Populate only the test Price IDs under review. Every configured price must be unique, positive, fixed per unit, in test mode, and active at checkout. Recurring plans require an exact one-month or one-year licensed interval; one-offs cannot recur. The code does not define prices or currencies.

| SKU | Sandbox-only Price ID variable |
|---|---|
| sovereign-monthly | LITYFIED_SANDBOX_PRICE_SOVEREIGN_MONTHLY |
| sovereign-annual | LITYFIED_SANDBOX_PRICE_SOVEREIGN_ANNUAL |
| book-where-illusions-end | LITYFIED_SANDBOX_PRICE_BOOK_WHERE_ILLUSIONS_END |
| book-nice-gets-played | LITYFIED_SANDBOX_PRICE_BOOK_NICE_GETS_PLAYED |
| book-why-being-poor | LITYFIED_SANDBOX_PRICE_BOOK_WHY_BEING_POOR |
| book-lantern-valley | LITYFIED_SANDBOX_PRICE_BOOK_LANTERN_VALLEY |
| digital-audio | LITYFIED_SANDBOX_PRICE_DIGITAL_AUDIO |
| digital-workbook | LITYFIED_SANDBOX_PRICE_DIGITAL_WORKBOOK |
| merch | LITYFIED_SANDBOX_PRICE_MERCH |

Optionally set comma-separated uppercase ISO alpha-2 codes in `LITYFIED_SANDBOX_SHIP_COUNTRIES` only after selecting markets for a shipping-address test. This affects books and merch only; if absent, those buttons are payment-only fixtures. No default markets, shipping rates, labels, or deliveries. Any unsupported country is rejected by Stripe; this list does not imply support. Use test addresses only.

[Adaptive Pricing](https://docs.stripe.com/payments/currencies/localize-prices/adaptive-pricing.md?payment-ui=stripe-hosted) is explicitly requested per hosted session, subject to Stripe eligibility. Enable/test it in the dedicated Sandbox independently. To force one location for a review, set `LITYFIED_SANDBOX_TEST_LOCATION` to its uppercase ISO alpha-2 code; the server supplies only Stripe's synthetic `test+location_XX@example.com` value, never the authenticated user's email. Leave it unset for natural localization. Use a new fixture account to compare market configurations when an earlier subscription session is still open. Locale/pricing support is not tax compliance; confirm jurisdictions and registrations and review [Stripe Tax for recurring payments](https://docs.stripe.com/billing/taxes/collect-taxes.md) before any live proposal.

## Required webhook setup and manual checks
Register a **Sandbox snapshot webhook only** at the approved sandbox host `/api/sandbox/stripe-webhook` and use its signing secret as `LITYFIED_SANDBOX_STRIPE_WEBHOOK_SECRET` in the same secret store. Set this before any provider test. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.paid`, `invoice.payment_succeeded`, and `invoice.payment_failed`. [Stripe webhook docs](https://docs.stripe.com/webhooks) explain snapshot setup and local Stripe CLI forwarding. Fixture tests do not require CLI or make a Stripe network request.

- Check that signed-out requests, foreign origins, production host names, altered webhook bodies, and unconfigured SKUs cannot proceed. Only same-origin, authenticated JSON `{ "sku": "..." }` reaches Checkout.
- For a single fixture account, click subscription choices in two tabs. Expect only one reserved tier; a duplicate of that tier resumes its existing session. A 45-minute reservation is retained through provider uncertainty; do not manually clear an open provider session. Returning via Cancel does not itself cancel Stripe's open Checkout. Never make a second Checkout link available merely because duplicate payment appears unlikely.
- Use Stripe test payment details once for monthly and a different fixture for annual. Confirm the server-only Passport tier appears after the signed webhook and that refreshing the browser return URL alone changes nothing. Check renewal, failed payment, cancellation, duplicate and out-of-order event delivery; checkout return never grants a tier. The webhook serializes provider retrieval and write for each subscription and never changes the account/tier mapping. Only `active` and explicit `trialing` count as access in the Passport reader.
- Test a one-time digital SKU, a book, and merch with test data. Verify no app receipt, fulfillment, order, or entitlements. For review, don't input personal info into hosted Stripe, even in Sandbox. This handler does not claim future production controls such as tax registrations, shipping fulfillment, live data retention, fraud monitoring, chargebacks, or disputes.
- Use dedicated credentials and provider capture evidence to test real Sandbox interoperability; the checked-in tests verify request config, signature parsing, gating, and mocked reservation logic only.

Run the local fixtures with `node --import tsx --test tests/stripe-sandbox.test.ts`. Provider warmup/location timing and real cancellation lifecycle need a separately authorized isolated account test. No production rollout or provider mutation is needed to review the code.
