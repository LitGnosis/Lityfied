> New draft-only candidate and separate review gate: see [private planning draft release hold](lityfied-studio-drafts-release-gate.md). The previous eight-routine review grant examples below remain staged review-only, not the default pilot grant set.

# Creator studio persistence candidate — isolated QA only

This is a separate additive schema for the proposed **invite-only adult account database**. It is not a hosted feature, does not create a public account, and has not been applied to any hosted database. It depends on the existing `lityfied_adult.identity(text)` session check (expiry, inactivity, revocation, disabled-account rejection) and leaves the adult, Watch, intake, checkout and fulfillment schemas unchanged.

## Actual isolated behavior

- Explicit opt-in required before draft creation or submission. Session identity selects the account; no client-supplied account ID. Consent revocation increments generation, deletes the account's drafts and submission snapshots, and rejects delayed pre-clear operations.
- Private bounded drafts (30 per account; 2,000-character concept) use an expected revision. Initial creation request UUID deduplicates exact retries within an account; changed retries or stale revisions fail. A draft remains private even from an owner-account reviewer.
- Templates are operator-curated adult metadata only, initially draft/unapproved. No initial templates or content; only approved metadata is browsable, and a remix must reference an approved template permitting remix in its original format. No media, protected source asset or rights reference is exposed.
- A creator explicitly attests rights and consents to review, which creates an immutable, private snapshot of the current draft and rights/AI/likeness declarations. At most 60 per account; a draft revision is submitted once. An edit does not change a submitted snapshot.
- Only an active owner can read all submitted snapshots and set `approved_for_review` or `rejected`; creators see only their own submissions. Unknown AI or likeness disclosure and retired/revoked template permissions block approval. An approval is **not** commercial clearance, release, licensing or a public page. No public publish state exists.
- All four tables use RLS without permissive policies, schema/table/sequence/function access revoked from PUBLIC. Fixed search paths on security-definer functions. No grant statements, runtime role or production data. The synthetic test grants only exact functions in an ephemeral database and checks unrelated-role/direct-table denial. Existing account ownership rules are reused.

## Not implemented / release gates

This schema stores short self-reported adult planning metadata only. No file ingestion, object keys, uploads, delivery/HTTP 206 ranges, native playback, CDN or transcoding, public creator profile, public video submission, child-facing content, commercial payouts or advertising. No protected media should be sent. Sensitive identifiers, confidential sources and child information must be prohibited at any future intake boundary; arbitrary user text requires safe display, validation, moderation, abuse limits and retention checks. Database metadata does not verify ownership, assets, rights or consent documents.

Before any hosted use, independently verify adult identity and account recovery, consent and deletion UX, owner authorization, rate limits, strict HTTP origin and CSRF, server-only session digest handling, protected storage and object-level access, upload scanning and quota, no third-party embeds, copyright/likeness review, accessible desktop/mobile workflows, backup/rollback, and a release grant review. No auto-publish. Never claim approval grants rights. Owner account rows referenced by review records cannot be deleted without operator handling; ordinary creator deletion cascades only their own metadata.

The expected staging sequence is existing adult schema, then this candidate, then independently reviewed exact restricted grants in an **approved isolated** database. Do not run it in an existing customer database. No production env flag or credentials are supplied here. No migration deployment is part of this work.

## Reproducible verification

Run `PGLITE_TEST_MODULE=/path/to/existing/pglite/dist/index.js node --test tests/creator-studio-postgres.test.mjs` with the already available PGlite installation (or omit the variable if installed). This opens a disposable in-memory database, applies the exact SQL, creates synthetic users, roles and template records, exercises consent, ownership, moderation, replay, revoke and zero publication states, and closes the database. No connection to production is used.

## Staged private HTTP adapter (December 25)

The exact metadata SQL above now has a **disabled-by-default**, adult-scoped HTTP adapter under `/adult/api/studio/[action]`. No public or creator-facing navigation links to it. Nothing is enabled or migrated. This is the prerequisite for a future invite-only hosted metadata workspace, not hosted video production. The existing offline Animation Studio and creator planner remain unchanged.

- Both `ENABLE_LITYFIED_ADULT_ACCOUNTS=true` and `ENABLE_LITYFIED_HOSTED_STUDIO=true` plus securely provisioned adult credentials and a distinct `LITYFIED_STUDIO_DATABASE_URL` are necessary. The adapter requires matching PostgreSQL host/port/database and different runtime login names, reusing the existing adult auth pepper strictly server-side. It uses the existing certificate-verified TLS pool without changing the provider network allowlist. No public registration is created.
- In the independently approved isolated database, apply the existing adult and studio staged migrations with the DBA account. Grant only the exact `STUDIO_ROUTINES` printed below to a dedicated Studio restricted runtime login; do not grant base tables, sequences, schema CREATE, privileged role membership, or other function execution. The account runtime login remains separate.

```sql
-- Illustrative grants for a pre-approved, pre-created restricted login; NOT auto-applied.
GRANT USAGE ON SCHEMA lityfied_adult, lityfied_studio TO lityfied_studio_app;
GRANT EXECUTE ON FUNCTION
 lityfied_adult.identity(text),
 lityfied_studio.set_consent(text,bigint,boolean),
 lityfied_studio.browse_templates(),
 lityfied_studio.save_draft(text,bigint,uuid,integer,uuid,uuid,text,text,text),
 lityfied_studio.list_drafts(text),
 lityfied_studio.submit_review(text,bigint,uuid,integer,uuid,boolean,boolean,text,text,text),
 lityfied_studio.list_submissions(text),
 lityfied_studio.moderate_submission(text,uuid,text,text)
 TO lityfied_studio_app;
```

`GET status` returns only enabled/private-metadata status or unavailable. Every private request checks adult account readiness, exact restricted Studio grants/RLS, existing cookie-derived adult identity, and same-origin Fetch Metadata. Mutations additionally require exact canonical Origin, JSON, fixed request keys, bounded UTF-8 content and unchanged server-assigned identity. No cross-origin or child-route calls, persistent tracking, uploads, binary delivery, third-party communication or publication. Existing SQL consent, generation/revision, ownership, idempotency, immutable review, rights/likeness disclosure, owner moderation and deletion rules still run within the database. Returned fields are allowlisted. An `approved_for_review` result is **not** publication or commercial clearance.

Adapter rate guard: in one process a maximum six concurrent requests, 240/minute overall, 60/minute per session digest and 20 mutations/minute per session digest. Only bounded ephemeral HMAC digests are held for a one-minute window; no IP logging. This is not a cross-instance rate limiter and is not sufficient evidence to admit public customers. Provider-side abuse monitoring and retention/crash/backup checks remain a release gate. No UI is published before live account/TLS/grant/two-account and isolated customer-data checks plus independent UX/security review. Never reuse creator metadata as a media upload placeholder or public catalog entry.

Local verification: `node --test tests/creator-studio-postgres.test.mjs` and `node --import tsx --test tests/creator-studio-http-route.test.ts`. The actual HTTP fixture uses only disposable PGlite DB data; no provider credentials, external accounts, media assets or production writes.
