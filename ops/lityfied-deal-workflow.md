# Lityfied private deal workflow — staged review only

This is an additive workflow on the prior separately gated intake SQL. It does
not duplicate the owner queue or copy inquiry email/details into a new record.
The public composer and disabled hosted intake route remain unchanged.

The reviewed stages are inquiry received → proposal ready → proposal approved
(client) → in production → delivery ready → delivery accepted (client).
These manual operational states do not issue proposals, signify signatures or
contractual acceptance, charge money, grant rights or send assets. The workflow
records role and time for each transition and rejects stale or forbidden ones.

The owner may create a deal from a non-expired intake record and assign a
separately provisioned client database principal. Each deal has an opaque UUID.
The client receives only its UUID, current stage and update time. No public
registration or automatic grant of access is included. The intake-only role
has no deal access. Owner and client logins must not be members of each other's
roles. The DBA alone provisions principal mappings and function grants (no
base-table read or write, no public grants). Never use a shared app login or
caller-supplied identity to bypass this boundary.

Sensitive intake details stay in the original intake schema. The existing
30-day expiration also gates deal reads and updates; the underlying physical
purge cascades to deal rows and audit history. This is deliberately not a
long-term contract or financial ledger.

## Local verification

Run with a local installed PGlite module; no remote connection is required:

    PGLITE_TEST_MODULE=/path/to/@electric-sql/pglite/dist/index.js node tests/deal-workflow-postgres-http-local.mjs

The test runs actual SQL and an in-process loopback HTTP adapter with
random QA-only bearer fixtures that map only to fixed database login roles.
The adapter is not a production API. It checks no-auth denial, role isolation,
cross-client read/write denial, replay/stale state handling, client-only
approval and receipt, owner-only production actions, explicit table access
denial, and TTL/purge cascade. It does not verify provider authentication,
actual delivery, legal acceptance, a production UI or hosted persistence.

## Before any hosted deployment

Existing intake release gates remain mandatory. Separately verify owner and
client identity provisioning, secure provider-authenticated identity mapping,
distinct database login isolation (not shared privileged web credentials),
credential storage/rotation, review consent and privacy text, tenant authorization,
request validation/rate limits, audit access, retention/backups and expired
access revocation with two real accounts in an isolated provider environment.
Only then review a hosted route and explicit owner-approved deployment.
No production configuration or live endpoint has been enabled by these files.
