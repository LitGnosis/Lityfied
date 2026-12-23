# Adult account and workspace candidate — staged, fail-closed

## Scope and controls
Standalone /adult/account/index.html and same-origin /adult/api/account/* routes. The page can ship disabled. No child routes, tracking, existing payment paths, existing inquiry/deal permissions or live records changed. No external communications, provider credentials, account creation, expenses or deployment.

Invitation-only identity (not public signup / not automatic email verification): operator verifies intended adult's identity through a trusted channel, generates one-use 256-bit random code, stores adultInviteDigest(code) with normalized email, exact DBA-assigned role, purpose and expiry, and delivers code privately. No automated emails. Activation requires matching email, valid invitation, adult attestation, 12+ character password. Roles player/client/owner are server assigned only.

Password scrypt N=32768, r=8, p=3, unique 128-bit salt, separate server HMAC pepper. Login proof calculated server-side; stored verifier not returned to runtime DB role. Limits five attempts per email per 15 minutes plus global ceiling; process scrypt concurrency two; no IP logging. Single-use challenges; random 256-bit sessions, HMAC-digested at rest. Cookie Secure, HttpOnly, SameSite=Strict, host-only, Path=/adult; 30 min idle, 8h absolute, logout revocation. Exact origin and same-origin Fetch metadata required for mutations.

Owner accounts require TOTP (RFC 6238, HMAC-SHA1, six digits, 30-second step, ±1 step window, DB monotonic replay rejection). Operator generates 160-bit TOTP secret; adultOwnerMfaEnvelope(Buffer of 20 random bytes,pepper) creates the AES-256-GCM encrypted envelope stored in owner invite. Enroll same secret privately using approved secure flow, never in chat/logs/repo. Recovery via separate DBA-issued, single-use purpose=recover invite for exact existing role; new password and owner MFA envelope; revokes old sessions and resets MFA replay counter. No user-selected roles or owner creation.

New private project titles and operational status only. No legal signatures, contract acceptance, rights grants, payments, file delivery or access to prior intake records. Existing staged lityfied_deals distinct database login principals untouched; never repurpose them. Client sees assigned projects only, player no projects, owner sees client emails and adult projects. Every DB operation authenticates opaque session, with restricted role granted only scoped functions listed in SQL. No base-table or sequence permissions. No shared-role bypass of legacy deals.

## Existing provider discovery
Read-only Neon metadata: legacy branch br-shiny-cell-au5341b7 in raspy-violet-14324696, prior reviewed identity document prohibits reuse. Parent identified Render private PostgreSQL dpg-dcbpo9cipgvc73fsgc5g-a / lityfied-growth-live-db-5697; external allowlist empty, preserve it. No connection URI obtained, database/schema verification, migration, role creation or provider writes. Standard PostgreSQL adapter fails closed if existing internal self-signed certificate lacks verified trust anchor or matching host name.

## Integration
Exact pins pg 8.16.3 and @types/pg 8.15.5 (central package/lock integration by parent). Only authorized existing Render DB, independently confirm approved isolated database/schema and quotas. No new paid resources, no public allowlist or secret exposure. Dedicated restricted runtime login and separate DBA migration role; apply SQL and specific grants in lityfied-adult-accounts.sql only on isolated approved data first. Do not use old intake/commerce/owner credentials.

Server environment:
- ENABLE_LITYFIED_ADULT_ACCOUNTS unset/off until actual provider verification.
- LITYFIED_ADULT_DATABASE_URL restricted runtime login, entered securely into Render.
- LITYFIED_ADULT_AUTH_PEPPER randomly generated 32+ bytes; store securely; rotation requires coordinated password/MFA recovery and session revocation.
- LITYFIED_POSTGRES_CA_PEM optional independently verified provider CA/certificate, strict hostname match; adapter always requires certificate verification, refuses weaker URL SSL overrides. Never disable TLS validation.

Headers: /adult/account/:path* strict CSP default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; no-store/noindex/no-referrer. /adult/api/:path* no-store/noindex/nosniff/no-referrer. Keep family routes independent. Cookie Path=/adult does NOT reach /family/*; adult authenticated leaderboard API must use /adult/api/leaderboard/* and call authorizeAdult(req) for server-resolved account UUID and role. No caller identity.

## Release gates
1. DBA-approved existing private database scope and free/existing capacity, trusted certificate/host verification. Isolated data only, additive migration, snapshot/rollback, restricted grants. Do not change external allowlist.
2. Verify two actual test adults, operator issued invite delivery, owner MFA enrollment/recovery, cross-account isolation, role permissions, expiry/revocation, browser on actual HTTPS, and family cookie isolation. No actual customer accounts without authorization.
3. Confirm production abuse controls and operational lifecycle: failed-login monitoring (no password or session logs), scheduled cleanup of expired challenges, buckets, invites and old sessions; retention/backups and delete/export process including leaderboard explicit erase. Review privacy and identity recovery policy before accepting customers. Existing legacy deal records remain separate.
4. Enable flag only after pass. If disabled UI refuses credentials. No automatic rights, payments, customer files or formal legal acknowledgments.

## Local evidence
Run with local existing PGlite:
PGLITE_TEST_MODULE=/path/to/pglite/dist/index.js node tests/adult-account-http.test.mjs

PGLITE_TEST_MODULE=/path/to/pglite/dist/index.js CHROMIUM_BIN=/path/to/chromium python tests/adult-account-browser.py

Actual HTTP service and PGlite SQL, real Node scrypt/TOTP, role and session checks. Browser fixture uses ephemeral pinned localhost HTTPS certificate and synthetic account; never deploy fixture or loosen production TLS. No hosted-provider proof claimed.
