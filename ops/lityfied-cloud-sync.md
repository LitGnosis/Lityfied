# Lityfied adult private cloud sync — tested release candidate, not activated

## Delivered

Two **alternative** SQL migrations. Use the existing Render/PostgreSQL approach when its isolated adult identity database is approved; the standalone Supabase migration is provided only for an independently approved Supabase Auth project. Do not apply both to the same customer data, repurpose the current inquiry/commerce DB, expose a service-role key, enable public signup, create a new paid service, change child routes, or advertise sync before actual provider verification. No production migrations, accounts, flags, secrets or paid resources were created.

| Data | Sync boundary |
|---|---|
| Watchlist | Existing reviewed adult catalog only. Explicit save/remove, revisions/tombstones, consent generation. Render preserves the existing watch progress schema. |
| Channel reminders | Saved channel + exact UTC program start from the reviewed schedule, maximum 12 future reminders; no push/email/service worker or background delivery. Existing guide must remain open for local notice. |
| Arcade Passport shards | Two actual adult local shard counters (Discernment Arcade and Illusion Breaker Arena). Private self-reported number only, never ranked XP, authority, game upgrades, transfer, prizes, payments or currency. |
| Private 30-day reflection tracker | Day number 1–30 and completed true/false ONLY. No journal text, mood, prompt answer, timestamp, or analytics. Keep reflection writing on the device; cloud does not backup or request it. Owner cannot see another adult's private progress. |

All operations require explicit adult consent, per-item revision and unique event ID for idempotency. Clear consent revokes the generation and deletes private watchlist/reminder/shard/reflection history; no delayed operation can resurrect pre-clear data. Base tables have RLS and no client access. Registries have no web writer. Family content and roles remain separate; no child data/account, links, analytics or scripts are added. Cloud UI is **not** exposed; `lib/lityfied-cloud-sync-client.mjs` provides an explicit opt-in first-party helper, not background auto-import. No changes to existing public local storage, game economy, Watch, family, payment or checkout.

## Existing Render / PostgreSQL (preferred, no new service)

1. In the approved isolated adult database, verify exact existing adult identity SQL and `lityfied-watch-commerce-staged.sql` separately. Apply `lityfied-cloud-sync-staged.sql` once as verified DBA only after backup/rollback/permissions review. It adds six private tables and the clear-on-generation trigger, not an adult identity provider. No seed data or grants by default.
2. Review `lityfied-cloud-sync-registry.review.sql` against the actual released catalog, source rights and deterministic guide. This optional operator-only registry candidate matches the expanded December 25 catalog's 23 adult reviewed items, six scheduled channel definitions and two local shard games; it is **not** automatically applied. A changed channel schedule requires fresh verified registry values. Status fails closed if registry diverges from the exact current release.
3. Existing approved adult database login and pepper stay server-side. Use a **different** restricted Cloud Sync login with exact function privileges, verified TLS, no DB/schema ownership or base table permissions, no role membership, no privileged roles. The service validates the grants and RLS itself before any operation. `ENABLE_LITYFIED_ADULT_ACCOUNTS=true` and `ENABLE_LITYFIED_CLOUD_SYNC=true` are necessary, as well as `LITYFIED_ADULT_DATABASE_URL`, `LITYFIED_ADULT_AUTH_PEPPER`, and `LITYFIED_CLOUD_SYNC_DATABASE_URL` matching the approved provider/database but with a different login. Never paste their values into chat, public frontend, code, or logs; leave flags off until actual operator/identity and two-account provider verification.

```sql
-- After DBA-reviewed isolated migration only; pre-created restricted login.
GRANT USAGE ON SCHEMA lityfied_adult,lityfied_watch,lityfied_sync TO lityfied_sync_app;
GRANT EXECUTE ON FUNCTION lityfied_adult.identity(text),
 lityfied_watch.enable_viewing(text,bigint),lityfied_watch.clear_viewing(text,bigint),
 lityfied_sync.registry(),lityfied_sync.list_state(text),
 lityfied_sync.mutate(text,text,text,bigint,integer,bigint,bigint,uuid) TO lityfied_sync_app;
```

Exact first-party API only: `GET /adult/api/cloud-sync/status`, `GET .../state`, `POST .../consent` (`{generation,enable}`), `POST .../mutate` (`{operation,item,startAt,value,generation,revision,event}`). A secure HttpOnly adult cookie determines identity; no caller account ID, raw digest, text or public signup. Mutations require same-origin Origin and Fetch Metadata, bounded JSON and exact keys. State is private/no-store. Rate guard in one service process: six concurrent, 240 calls/min total, 60 session calls/min, 20 session mutations/min, tiny ephemeral HMAC-keyed counters; not a substitute for provider-level distributed abuse control. Database bounds: 250 Watch items, 12 future reminders and 250 reminder records, 100 game records, 30 reflection days, bounded idempotency records. A full account consent clear erases all; reminder tombstones older than 30 days are pruned on a valid future reminder mutation. No automatic notification or public leaderboard.

## Standalone Supabase (separate, not provisioned)

`supabase/lityfied-cloud-sync.sql` is plain Supabase-compatible PostgreSQL SQL, designed for the SQL editor/migration pipeline of an approved project that has standard Supabase Auth (`auth.users`, `auth.uid()`, `anon`, `authenticated`, `service_role`). It creates a private non-exposed schema, RLS enabled on all tables, no direct privileges, and three `public` RPC entrypoints executable only by `authenticated`. Real account authorization is the JWT identity via `auth.uid()` plus a separate **operator verified adult membership**. Public signup or profile metadata is never authority. Operators must independently verify an adult before creating a membership, then use the actual approved UUID of that person; no demo users in production. Membership deactivation revokes consent and erases private state. Account deletion cascades. Never use the SQL editor with another customer's data or add `lityfied_cloud_sync` to exposed schemas. No service-role API key in a browser.

1. Only after project and privacy/security approval, run `supabase/lityfied-cloud-sync.sql` once in isolated staging. Do not run the Render migrations there.
2. Review and manually apply `supabase/lityfied-cloud-sync-registry.review.sql` for the exact current verified released metadata; confirm rights/schedule and retire changed items. The registry supports only approved active adult content.
3. Verify real Supabase Auth sessions, issuer/redirect/email verification/recovery/revocation, two-account JWT access over actual HTTPS, no anonymous/child membership, and provider-level rate/abuse/retention/backup settings. Only a trusted operator may activate an adult membership with a separately verified existing Auth UUID: `INSERT INTO lityfied_cloud_sync.adult_members(account_id,active) VALUES (approved_verified_uuid,true);` (illustrative placeholder; do not execute without verified identity).
4. The signed-in **adult** client's ordinary Supabase authenticated session may call these RPCs. Do not use a service key, a caller-supplied account ID, or automatically import reflection writing.

```js
// supabase is the already approved signed-in adult client, not a new connection.
// Explicit consent action and refresh; do not run on a public or child page.
const {data: state, error: readError} = await supabase.rpc('lityfied_cloud_sync_state');
if (readError || state?.status !== 'ok') throw Error('Cloud sync unavailable');
// Only from a deliberate opt-in action:
const consent = await supabase.rpc('lityfied_cloud_sync_consent', {
  expected_generation: state.generation, enable: true
});
if (consent.error || consent.data?.status !== 'enabled') throw Error('Refresh consent');
// Then refresh state. Example: mark day 1 complete, no writing or note text.
const {data: latest} = await supabase.rpc('lityfied_cloud_sync_state');
const day = latest.reflection_days.find(d => d.day_number === 1);
const result = await supabase.rpc('lityfied_cloud_sync_mutate', {
  operation: 'reflection', item: '1', start_at: null, new_value: 1,
  expected_generation: latest.generation, expected_revision: day?.revision ?? 0,
  event: crypto.randomUUID()
});
if (result.error || !['saved','duplicate'].includes(result.data?.status)) {
  // Stale/conflicting data: refresh; never replay a modified request automatically.
  throw Error('Sync not saved; refresh');
}
```

Other `operation` values: `watchlist` with reviewed title slug + 0/1; `reminder` with reviewed channel ID + exact UTC start in epoch milliseconds + 0/1; `shards` with approved game slug + bounded nonnegative local count (self-reported); `reflection` with day string `1`–`30` + 0/1. Only reminders use non-null `start_at`. Use fresh unique event IDs for new explicit decisions and the identical ID only for the identical retry. Refresh on conflict. Consent erase is `enable:false` at current generation; there is no server journal text to export.

## Test evidence and release gates

`node --import tsx --test --test-concurrency=1 tests/cloud-sync-client.test.mjs tests/cloud-sync-route.test.ts tests/watch-commerce-postgres.test.mjs tests/ready-only-release.test.cjs` runs exact Render schema and existing watch SQL in disposable PGlite, real loopback HTTP tests, standalone Supabase SQL against simulated authenticated JWT claims, and client/gate tests. Supabase is **not connected**, and simulated JWT claims are not proof of a live provider. No hosted account, real personal data, paid resources, actual customer signup, or hosted-notification delivery was tested. Before production confirm authorized existing capacity, verified TLS, isolated credentials, backup/restore, retention, identity recovery and account deletion, production abuse/rate controls, two independently authorized live test accounts, privacy/consent UX, and strict family separation. Keep local experiences working until these checks pass. This work does not enable hosted AI rendering or media uploads.
