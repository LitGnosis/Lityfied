# Hosted Passport: approved isolated provider gate (#423)
## Facts and precise scope
Existing Lityfied #423 private adult cloud-sync panel is deployed default-off. Current public account route is unavailable, not a hosted-account release. Lit Gnosis Flame Passport demo and gold-flame hunt explicitly use only browser-local storage; do not claim those data sync across domains. Lityfied manual private Arcade shard and numbered reflection completion flags are not ranked XP, public signup, automatic imports, or journal text. Separate Lit Gnosis cross-domain account integration is not yet implemented, and existing coach/member/customer DB is not reusable for this gate.

Read-only provider audit: existing Render free isolated QA fixtures are suspended with no database credentials and unrelated prior branches. Production Render has one existing private growth DB; don't change its allowlist, credentials or schemas. Existing Neon org reports free, Vercel-managed, and has existing book-order, sandbox, vault, lead-desk and legacy DBs. No isolated Passport DB or assured remaining capacity identified. Do not use any of those DBs or reactivate unrelated operations. No existing connected Supabase/Firebase account/project authorized for this task. No provider account, paid resource, secret, migration or flags changed.

## A viable free provider option, subject to owner access and quota
Supabase's published Free plan allows two active projects with 500 MB database each; free projects may pause after about seven days of low activity and free service is not always-on/SLA-grade. The shared session pooler is IPv4-compatible (port 5432), accepts a dedicated LOGIN role with username ROLE.PROJECT-REF, and supports certificate/hostname verification. No paid IPv4 add-on, third-party hosting or API key is needed. Existing Render remains the web server, Supabase is only the isolated database. Use the current provider's verified dashboard certificate and SSL enforcement. Do not use the transaction-pooler port 6543 or unverified TLS. Official sources:
- https://supabase.com/pricing
- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://supabase.com/docs/guides/database/postgres/roles
- https://supabase.com/docs/guides/platform/ssl-enforcement
- https://supabase.com/docs/guides/platform/free-project-pausing
- https://supabase.com/docs/guides/api/securing-your-api

**Owner access action:** Sign into the owner's existing Supabase dashboard at https://supabase.com/dashboard. Confirm the organization is Free, two-project limit not exhausted, no payment/add-on required, and authorize one fresh, empty, isolated database-only project for Lityfied adult Passport QA. If the account does not exist, owner signup/approval is necessary before any enrollment. Do not select Pro, IPv4 add-on, dedicated pooler, or custom domain. If a free slot is not available, stop. A free QA project is not a commercial uptime guarantee. Keep secrets in the dashboard/private operator environment, not chat. For project creation (only after owner/provider approval), turn off Data API exposure in Advanced Options / API Settings; the existing first-party Render app uses its own invite-only account API, not Supabase Auth or a public Data API. Do not mix or apply the standalone Supabase Auth migration alternative in this project. Enable Postgres SSL enforcement on this isolated project, download the project CA from Database Settings, and copy its exact session-pooler endpoint from Connect. Retain independent backup/restore and privacy/retention plans.

Use exact current source and existing `ops/lityfied-adult-accounts.sql`, `ops/lityfied-watch-commerce-staged.sql`, `ops/lityfied-cloud-sync-staged.sql`, then separately rights-reviewed `ops/lityfied-cloud-sync-registry.review.sql` only once on the approved empty project (operator sequence in `ops/lityfied-cloud-sync.md`). No app schemas exposed publicly; same DBA isolation and scoped function grants as existing operator instructions, distinct login roles `lityfied_adult_app` and `lityfied_sync_app`. Never use postgres/admin/service-role credentials at runtime. Inspect exact current release registry before writing: six expected channels, two games and 23 reviewed adult titles. The service status verifies channels/games exactly and presence of a reviewed catalog; DBA must separately confirm exact catalog set vs current public feed before release. No child records.

Configure private (not NEXT_PUBLIC) env using authorized secure secret entry. Examples are **illustrative URI shapes only**, not credentials:
```
LITYFIED_ADULT_DATABASE_URL=<secure session-pooler connection URI, verify-full TLS>
LITYFIED_CLOUD_SYNC_DATABASE_URL=<secure session-pooler connection URI, verify-full TLS>
LITYFIED_ADULT_AUTH_PEPPER=<separate 32+ random bytes stored securely>
LITYFIED_POSTGRES_CA_PEM=<exact independently verified dashboard CA PEM>
```
URI passwords must be percent-encoded. No query extras, sslrootcert file path, user/host override, weak ssl mode, or tenant mismatch are allowed by hardened adapter. Both account and sync runtime roles must be distinct roles on same database, host, port AND shared-pooler tenant. Equivalent existing direct PostgreSQL connection with strict TLS is supported.

## New actual provider preflight — before feature flags
Use a private approved executor with exact checkout and existing dependency lock. Set the three protected values and optional verified CA above privately, then:
```sh
LITYFIED_PROVIDER_PREFLIGHT_CONFIRMED=YES node --import tsx scripts/verify-adult-provider-preflight.ts
```
Expected successful output only: `{"ready":true,"stage":"provider_readiness_passed"}`. On anything else inspect private provider settings, no enablement. Missing approval returns exit code 2 with stage operator_confirmation_missing; missing keys fail closed. Script connects through the actual production adapter, pins separate authenticated physical connections, verifies client TLS authorization and backend SSL, enters server-enforced BEGIN READ ONLY, validates actual current roles/database, checks adult role's exact least-privilege grants, and calls actual cloud-sync status predicate against read-only scope. Roll back transaction on completion; no account/customer rows, invites, passwords, state mutations, customer email, flags or raw exception output. This command has not been run against an actual hosted provider because none is authorized/available. Passing establishes provider readiness only, not end-to-end hosted identity. Verify backups, erase/retention, expiry, abuse controls and owner MFA/recovery as previously specified. Then run authorized two-disposable-adult browser test on actual HTTPS in a controlled release; provider preflight never opens public accounts. If any result fails, keep flags off. In a failure do not retry with root DB credentials or weak TLS.

## Local candidate changes/evidence
- Shared adapter uses explicit parsed fields (driver query-param authority override blocked), strict verify-full, shared-pooler tenant equality; runtime adult account, cloud and hosted studio validate adult role exact grants/nonprivileged metadata before using it; leaderboard DB now must match same adult account database with separate role.
- New focused tests for URL/tenant/weak-TLS/host-user override, missing approval/config and real isolated SQL grant-denial predicate. Existing test coverage for password KDF, account isolation, consent, route gates and family scope reran; no repeated PGlite evidence misrepresented as provider proof.
- No data operations, account activation, flags, prices, child routes or production changes. User must authorize actual isolated provider access and retained free capacity; production cross-domain Passport still unfinished.
