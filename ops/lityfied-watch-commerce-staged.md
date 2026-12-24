# Watch commerce and account persistence — isolated migration candidate

**Status: local SQL candidate only. Do not apply to production.** The current public Watch catalog, scheduled channels, Shorts browser-local features, existing inquiries, Stripe and account operations remain unchanged. This is not an ad server, financial ledger, payment processor, seller registry, impression collector, campaign publisher, revenue report, or hosted account launch.

## Prerequisite and scope

Reuse the separately reviewed invite-only adult account schema in `ops/lityfied-adult-accounts.sql` and its `identity(text)` function. The candidate migration is only for that separately approved database, using one dedicated non-web function/table owner with schema access and REFERENCES privilege to the adult account IDs; the owner must have the minimum access needed to verify adult account roles and execute the existing identity function. Do not apply to the legacy shared auth, public inquiry/intake, leaderboards, Stripe/commerce, family, or other database. Do not make the runtime login a member of a schema-owner role.

`lityfied-watch-commerce-staged.sql` creates the separate `lityfied_watch` schema and **no data**. No roles, external calls, grants, triggers on legacy tables, invoices, payment products, live ads, sponsor records, permissions, or public routes are created. Existing account IDs are referenced, not duplicated; there are no additional emails, session secrets, IP logs, tracking cookies, or child identities.

- Catalog is an owner-reviewed adult metadata registry; default draft/unreviewed/non-ad-eligible. An active row requires actual rights reference and review date. Ad eligibility is an independent explicit review, not automatic rights clearance. A catalog ID is not a grant of distribution or advertising rights.
- Viewing (watchlist and progress) requires explicit adult opt-in. The actor is derived from the existing authenticated session, never supplied by a client. Even the owner only sees their own viewing records. Generation-matched consent and clear requests reject delayed opt-ins/clears; a generation change invalidates pre-clear events; expected item revision rejects stale/out-of-order updates; per-account event UUID supports exact replay without duplication or modified payloads. Watchlist tombstones preserve revision safety and are removed on clear.
- Commercial inquiries accept authenticated clients only; campaign/sponsorship/offer drafts can only be prepared by an authenticated owner, with the client derived from their owning inquiry/campaign. Draft quotes are owner-only and nonbinding. Minor-unit amount and currency are proposal metadata, not a charge. No function publishes, accepts, activates, signs, invoices, pays, tracks impressions, or collects a payment.
- Every catalog/campaign audience must be adult. A campaign's delivery bit is **database-constrained to false**, and active delivery state does not exist. Even a direct invalid insert fails. New campaign requires reviewed adult ad-eligible item and matching client inquiry. Eligibility revocation is not blocked by historical campaigns.
- Reports are empty until independently verified evidence is approved. No writer or generated metric pipeline is included. Owner-review role, dates, evidence hash/reference and campaign/client composite FK required. Non-owner sees only their own released commercial records and report summary, not private evidence reference. Do not interpret a synthetic test record as a real campaign/report.
- Tables deny direct runtime access via ACL and row-level security (no public policies); approved SECURITY DEFINER functions pin `search_path=pg_catalog` and use fully qualified objects. All existing auth expiry/revocation/role checks remain required.

## Exact candidate runtime grants — operator review required

Apply only after actual isolated DB authorization, backups and rollback plan, app-level route authorization/CSRF/consent, retention review, and local/hosted two-account verification. The following is an exact **example role name** for a new separately approved restricted login; it is not created or granted by the migration:

```sql
GRANT USAGE ON SCHEMA lityfied_watch TO lityfied_watch_api;
GRANT EXECUTE ON FUNCTION
 lityfied_watch.browse_catalog(text),
 lityfied_watch.enable_viewing(text,bigint),
 lityfied_watch.clear_viewing(text,bigint),
 lityfied_watch.list_viewing(text),
 lityfied_watch.mutate_viewing(text,text,text,integer,bigint,bigint,uuid),
 lityfied_watch.submit_inquiry(text,text,text,text,text,uuid),
 lityfied_watch.open_campaign(text,uuid,text,uuid),
 lityfied_watch.draft_offer(text,uuid,integer,text,text,uuid),
 lityfied_watch.list_inquiries(text),
 lityfied_watch.read_inquiry(text,uuid)
 TO lityfied_watch_api;
```

No base-table, sequence, trigger-helper, schema CREATE, catalog mutation, report import, underlying adult identity, account verifier, invite, public-intake, or payment schema grants. The app must call functions with bound parameters from server-verified cookie/session only, never take a raw identity or session hash from client payloads. Require same-origin mutation requests, explicit consent and bounded inputs; no family route connection. No public endpoint is created by this candidate.

## QA, retention and remaining gates

Run `node --test tests/watch-commerce-postgres.test.mjs` in a disposable in-memory PGlite database with the existing adult-account SQL. It creates only synthetic fixture accounts and records, checks recovery/replay/revocation, two-client and owner privacy boundaries and database-denied delivery/child writes.

Viewing clear immediately deletes per-account saved progress, watchlist and mutation ledger and invalidates the previous generation. Account deletion cascades owned viewing/commercial rows via existing account FK; owner-review report provenance may require separate contractual retention review. Before hosted use, define and verify retention policy and DBA-only cleanup for expired viewing events (e.g. review/prune old events only after stale revision/generation guarantees are tested), commercial inquiries and verified report evidence. Current caps: 250 watchlist/progress items, 5,000 viewing event records, 20 inquiries/client/day, 50 draft offers/campaign. These are safety bounds, not a commercial service promise. No cleanup worker scheduled.

Do not claim production DB migrations, secure hosted accounts, commercial orders, advertisers, revenue, impression reporting, ad delivery or cloud viewing sync are operational from this candidate. Those require independently authorized hosted setup, exact grants, verified HTTP isolation, operational policy and actual transactions or measured source evidence. No change to existing payments or public/family experiences.
