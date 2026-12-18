# Lityfied Studio · Phase 3 sandbox review
Owner: Joey Sosa (@JoeyGotMeLit), Lit Gnosis LLC.

## Scope
This draft stacks on Phase 2 draft PR #159 so the review diff shows Phase 3 only. Merge or deploy neither PR without separate written approval. This build does not create a hosted preview, contact customers, send verification emails, provision hosting, change DNS or billing, initiate live payments, or modify existing checkout products and routes.

`/sandbox/passport` is the adult tester entry point. Browser-only play still works independently. The tester signs in using a six-digit email code, chooses to save this browser's eligible adult exploration/badges, and sees the same account summary on another device after signing in again. Local progress stays on the device. Saved XP is derived from the accepted unique experience IDs; browser-imported fiction achievements are not an entitlement or competitive leaderboard. No family activity, supporter anniversary preview, high scores, or purchase records are imported. Logout clears the test session from the tab; short-lived tokens only, no refresh token in the browser. Stripe checkout return text is not proof of any payment.

### Sandbox accounts
1. Use a dedicated non-production origin and database with fake/test data only. Keep `LITYFIED_SANDBOX_ENABLED` off outside that environment. For local integration with providers use loopback in Next dev mode; the production build keeps loopback disabled. Use fresh test-only provider configuration rather than reusing production projects or users.
2. Create or select a dedicated test Supabase project. In its test passwordless email template use the six-digit `{{ .Token }}`, not a link. Authorize exact test recipients, disable public sign-ups, and pre-provision invited tester accounts; the relay always requests `create_user:false`. Supabase auth throttles requests. No email is sent by local tests.
3. Supply the explicitly configured preview origin, the test project's HTTPS URL and its public publishable/anon key, not its secret or service-role key. Use a least-privilege dedicated sandbox database credential, and apply the staged SQL only to the test database. Do not paste credentials into chat, GitHub, screenshots, or logs.
4. For privacy testing, verify two invited test accounts cannot view one another's progress. Document test data deletion after sign-off, including deleting the test user in Supabase and removing their rows in the sandbox database; leave genuine Stripe records and customer data untouched.

### Sandbox checkout
- Configure distinct Stripe **test-mode** Price IDs for the monthly and annual Sovereign Pass and the selected one-time items: the four books, digital audio, workbook and merch. No catalog prices were invented and no existing Price ID is assumed. Enable only SKUs intended for the test. Use the test-only key and signed webhook configuration. Local tests use fixtures only.
- Stripe selects and shows local currency when available. Check display and charged currency with Stripe's supported test locations, and test recurring and one-time orders separately. Automatic currency conversion is not shipping, tax registration, fulfillment, market eligibility, or a payout guarantee.
- Use test payment details only. Success/cancel redirects don't change an entitlement. Verify the account stays free until an authenticated Stripe webhook reconciles an eligible test membership; test retries and canceled/expired/inactive subscriptions. This test storefront does not send receipts, ship products, or deliver digital licenses.
- Production rollout is explicitly outside Phase 3: opt-in/privacy policy, proper fulfillment, catalog and prices, regions/returns/tax, purchase emails and accounting require separate review.

Official references: [Supabase passwordless email](https://supabase.com/docs/guides/auth/auth-email-passwordless), [Stripe Adaptive Pricing](https://docs.stripe.com/payments/checkout/adaptive-pricing) and [Stripe testing](https://docs.stripe.com/testing).

### Environment checklist (sandbox only)
| Purpose | Configuration |
| --- | --- |
| Runtime | `LITYFIED_SANDBOX_ENABLED`, `LITYFIED_SANDBOX_ORIGIN` (exact, no trailing slash) |
| Identity | `LITYFIED_SANDBOX_SUPABASE_URL`, `LITYFIED_SANDBOX_SUPABASE_ANON_KEY` (public client credential) |
| Persistence | `LITYFIED_SANDBOX_DATABASE_URL` (dedicated sandbox role and database) |
| Stripe | `LITYFIED_SANDBOX_STRIPE_KEY` (test only), `LITYFIED_SANDBOX_STRIPE_WEBHOOK_SECRET`, `LITYFIED_SANDBOX_STRIPE_BINDING_SECRET` (stable random 32+ characters) |
| Test catalog | `LITYFIED_SANDBOX_PRICE_SOVEREIGN_MONTHLY`, `LITYFIED_SANDBOX_PRICE_SOVEREIGN_ANNUAL`, `LITYFIED_SANDBOX_PRICE_BOOK_WHERE_ILLUSIONS_END`, `LITYFIED_SANDBOX_PRICE_BOOK_NICE_GETS_PLAYED`, `LITYFIED_SANDBOX_PRICE_BOOK_WHY_BEING_POOR`, `LITYFIED_SANDBOX_PRICE_BOOK_LANTERN_VALLEY`, `LITYFIED_SANDBOX_PRICE_DIGITAL_AUDIO`, `LITYFIED_SANDBOX_PRICE_DIGITAL_WORKBOOK`, `LITYFIED_SANDBOX_PRICE_MERCH` |
| Optional physical address test | `LITYFIED_SANDBOX_SHIP_COUNTRIES` (approved country codes only; unset tests payment without collecting shipping) |
| Optional currency test | `LITYFIED_SANDBOX_TEST_LOCATION` (one supported ISO country code; Stripe receives only a synthetic test alias) |
| Signed webhook route | `/api/sandbox/stripe-webhook`, test events only. Subscribe to `checkout.session.completed`, async payment outcomes, subscription created/updated/deleted/paused/resumed, and invoice paid/payment succeeded/payment failed. |

Activation order: migrate the dedicated test database; validate origin, providers, and catalog; prove the disabled/unauthenticated cases; exercise payments with disposable test accounts in a sandbox; verify that canceling/retrying never changes live access. After Phase 2 is separately approved and merged, retarget/rebase this draft before considering any future merge. Do not merge the stacked draft into its Phase 2 review branch.
