# Lityfied hosted identity, deals and payment readiness — staged review only

**Checked December 23, 2026. No production resource changed, branch created,
credentials exposed, synthetic provider account created, live payment made,
new price created or paid service enabled.**

## Provider readback

- Existing Lityfied Render web service (`srv-dc8b94lg1s2s739anaqg`) is active.
  Read-only environment-name inventory confirms the inquiry-specific DB URL,
  dedup/worker secrets and flag names exist, as well as legacy-commerce and
  read-only migration configuration names. No managed identity configuration,
  per-account database credential registry, dedicated commercial Stripe keys or
  signed-webhook secret appear in direct service environment-name results.
  This inventory does not read secret values or prove their validity. No linked
  environment-group values were inspected. Existing inquiry activation remains
  gated by its documented separate-database, reviewer, purge, consent and
  abuse-control checks. Do not expose or repurpose the intake database login.
- An existing Neon project contains the branch
  `lityfied-dual-engine-pr-20261111` (`br-shiny-cell-au5341b7`); its compute is
  idle and a managed Better Auth integration exists. It is a legacy branch
  sharing project lineage in the organization marked free and associated with
  the prior, now prohibited hosting platform. It does not establish the separate
  approved production database demanded by the current staged inquiry policy.
  The real auth settings currently permit localhost and legacy host redirects,
  allow public signup without email verification, and do not revoke sessions on
  password reset. Sign-in, verified email, authorized principal provisioning,
  role isolation, logout and production custom SMTP were NOT provider-tested.
  Do not reactivate, change trusted domains, or reuse this old branch without
  explicit scope, resource ownership and approved isolated test verification.
- Stripe sandbox actual catalog readback: six active USD test prices belong to
  existing Lit Gnosis book editions and vault/circle; no dedicated Lityfied
  commercial or Creator package price. Zero webhook endpoints are registered
  in that designated sandbox. No new price, session, webhook endpoint, provider
  event, live charge or refund was made. Existing prices are unrelated and must
  not be reused. The old physical-product checkout route remains separate and
  gated; neither this document nor the tests activate it.

## What was developed and demonstrated locally

```
PGLITE_TEST_MODULE=/path/to/@electric-sql/pglite/dist/index.js \
LITYFIED_SOURCE_ROOT=/path/to/Lityfied node staged-ai/commercial-review/lityfied-deal-auth-review.test.mjs
PGLITE_TEST_MODULE=/path/to/@electric-sql/pglite/dist/index.js \
LITYFIED_SOURCE_ROOT=/path/to/Lityfied node staged-ai/commercial-review/lityfied-commercial-settlement-review.test.mjs
```

The default source root is the repository containing the existing staged SQL
and Stripe package. These tests are review scripts; no changes to mounted routes,
secrets, dependencies, public login, user registration, checkout, deployment or
network configuration are needed to run them. No new services are required.

- 34 actual local HTTP assertions use synthetic password hashes in memory,
  Ed25519 JWT signatures generated from ephemeral test keypairs, expiry and
  issuer/audience checks, fixed server-owned mapping of immutable subject to
  separate database role, and verified synthetic active-session revocation.
  They exercise real PGlite SQL: client A/B isolation, owner/client role
  transitions, unauthorized unknown subject, forgery, role spoof, duplicate
  transition, sign-out/re-login, direct table access denial and 30-day purge.
  The synthetic fixture contract includes `sid`, `emailVerified` and expected
  audience solely to test a fail-closed boundary. Actual Neon token/session
  semantics and claims must be confirmed before any provider-specific mapping;
  the review code is not a replacement for a supported production auth SDK.
- 18 actual local HTTP settlement scenarios use the installed Stripe SDK's
  synthetic HMAC webhook signature/timestamp generation and verification and
  real local PGlite transactions. Approved scope is a test fixture with an
  explicitly synthetic price/session/payment intent. Canonical simulated
  readback must match correct price, known currency, subtotal, tax, exact
  total and payment intent. Invalid/stale signatures, live events, unpaid
  state, foreign or mismatched amount/price, surprise shipping or discount,
  unknown quote, temporary read failure and event/session duplicates do not
  create a spurious verified record. A verified entry explicitly records
  `verified_local_review_only`, not a customer order, entitlement, production
  start or payout. Refund handling remains a production gate; irrelevant events
  are ignored in this fixture. No real Stripe event delivery was tested.

## Production release gates — in order

1. Verify user-authorized dedicated database target and free-plan quotas before
   using provider compute. No legacy shared-resource migration, unsuspension,
   paid plan or new resource without approval. Preserve intake/commerce data and
   distinct least-privilege credentials. Verify reviewed migration and rollback
   on approved isolated data first; no credentials in chat, logs or repo.
2. Verify managed identity using supported SDK with real provider claims, a
   pinned trusted issuer/JWKS and appropriate audience, confirmed exact allowed
   origins, email verification, password-reset/session revocation behavior,
   rate limiting and owner-controlled verified identities. Public signup must
   not grant deal membership. Do not treat client-side storage, payment session
   completion, email text or role supplied by caller as authentication.
3. Provision distinct client and owner DB principals through approved secure
   server-side identity mapping. Verify provider-issued two-account login,
   restricted database permissions, cross-account requests, expiry/purge,
   logout and owner/client workflow in an isolated environment with only
   authorized synthetic addresses. Do not grant broad admin access or shared
   service-role bypass. Verify no response leaks client data or credentials.
4. Review written scope, approval, taxes, rights, capacity and cleared funding
   for a future dedicated commercial catalog. Configure only the approved
   Stripe sandbox with distinct test price IDs, restricted credential and actual
   sandbox webhook signing secret, verified by provider. Make test-only
   canonical session/payment/line-item reconciliation and durable event ledger
   work against authorized isolated persistence. Include failures, duplicate
   delivery, refund, retry/restart, manually approved milestones, and actual
   entitlement revocation where applicable. Real client funds or live test
   charges are never used as evidence. Do not reuse existing Lit Gnosis prices
   or invent proposed product prices in Stripe.
5. Enable nothing until tests pass and user authorization for live commercial
   pricing, capacity, actual tax and fulfillment costs, data retention,
   customer terms, and settlement handling is confirmed. Keep current shop,
   user-facing inquiry composer, public resources and adult/family isolation.
