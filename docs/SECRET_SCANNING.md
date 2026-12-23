# Free local credential guard

Run from a trusted Git checkout with Node.js:

- `node scripts/redacted-secret-scan.cjs --self-test` — synthetic-only verification.
- `node scripts/redacted-secret-scan.cjs --staged` — inspect staged changed blobs before commit.
- `node scripts/redacted-secret-scan.cjs --head` — inspect the current committed tree.
- `node scripts/redacted-secret-scan.cjs --history` — inspect reachable local history/refs (shallow clones are incomplete).
- `node scripts/install-secret-precommit.cjs` — optional local pre-commit hook; refuses to overwrite an existing or custom hook.

No network or paid service is used. The script prints pattern names, counts, and shortened Git blob IDs, never matched values or paths. A finding is a potential credential, not proof of validity. Treat it privately: stop publication, verify locally, request owner-authorized key rotation/revocation as needed, and only then plan history cleanup. Do not copy values to messages or issue trackers. Binary objects and objects over 16 MiB are skipped with counts; encoded secrets, unusual formats and provider coverage outside the signatures can be missed. A clean result is not a security certification.

Use existing GitHub dependency graph, Dependabot alerts and security updates where free and authorized. Keep updates as reviewable PRs; do not enable auto-merge. GitHub Secret Protection or Code Security on private repositories can require paid licenses; no purchase/activation without owner approval. Before enabling public-repository standard-runner CI, review repository visibility and keep workflow permissions read-only, no credentials, no external scanning reports/artifacts. Private hosted CI requires verified free budget; this local guard works without it.
