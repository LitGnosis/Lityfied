# Native merch checkout: sandbox-only server reference

This module is intentionally unmounted. No routes, public client configuration, database migrations, payments, or fulfillment jobs are enabled. The one QA SKU, USD amounts and US destination are test fixtures; do not advertise them to customers. This result is not a production integration or confirmation of actual fulfillment.

Run `node --test references/native-merch-checkout/contract.test.mjs` from the root. The five tests use fakes; there is no network and no charge.

## Required adapter boundaries

- Instantiate the official Stripe Node SDK only in a non-production process with a dedicated sandbox key and matching webhook secret. Keep them server-only. Match the webhook endpoint API version to the SDK pin. The module rejects live or missing keys and rejects production outright.
- Supply a durable transactional store. Reserve once by unique `(owner, requestId)`; return the original immutable snapshot if it exists. Bind by compare-and-set; reject a different session or owner. Enforce unique Stripe session, payment and event IDs and transactionally compare the order/session before advancing payment status. A real database adapter needs concurrency and restart tests; the unit-test Map is neither durable nor suitable.
- Authenticate the request and derive the opaque owner server-side. For guests a future adapter can provide a stable server-issued, signed, Secure/HttpOnly session rather than requiring an account. Use origin checks/CSRF defense where applicable, per-owner plus endpoint rate limits, and appropriate input/body limits. Never trust owner, amounts or shipping from caller inputs.
- Return the session client secret only to its owner, using a no-store, redacted HTTPS response and official Stripe.js. Do not write it to DOM diagnostics, links, logs or analytics. Return/close handlers only read status, never fulfill. No wallets or domain configuration are claimed verified.
- Send Stripe's original webhook bytes directly to the SDK verifier before JSON parsing. Return retryable failures on transient/database errors. Persist once and acknowledge delivery; don't call a printer or send a customer email from this reference.
- `redirect_on_completion: never` retains the embedded flow and limits redirect-based methods. Before any production work, validate carrier quotes, jurisdiction/tax handling, refund/dispute behavior, storefront terms, provider-specific product and variant mapping, branding permissions, up-to-date wallet domain support and a customer-data handling policy. Obtain approved prices, fulfillment routing and taxes; separately build and test a transactional fulfillment outbox and provider idempotency. Do not remove the production gate to activate this reference.

References: [Checkout Session API](https://docs.stripe.com/api/checkout/sessions/create), [Stripe fulfillment](https://docs.stripe.com/checkout/fulfillment), [Webhook signatures](https://docs.stripe.com/webhooks/signature).
