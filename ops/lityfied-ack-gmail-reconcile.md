# Staged acknowledgment reconciliation — no sender

Only after an approved isolated sender has claimed a previously consented and authoritatively unsuppressed inquiry, use its generated opaque Message-ID in the sole controlled test message. Never expose the inquiry fingerprint, content, or recipient in the lookup query, log, event, or output. This adapter only reads an injected existing Gmail transport; it does not create a mailbox, mint credentials, call the provider directly, send or write state.

1. Bind the existing authorized sender mailbox. Gmail users.messages.list with q=rfc822msgid:<...>, labelIds=SENT, and maxResults=2. Do not rely on resultSizeEstimate. Google documents that q is unavailable with the isolated gmail.metadata scope; do not change OAuth permission without approval.
2. For exactly one result with no next-page token, read users.messages.get format=metadata and only Message-ID, To, Cc and Bcc headers. Require SENT, exact Message-ID, no Cc/Bcc, exact normalized single recipient, and provider ID. Header rewrite or unavailable search is not proof. Never broaden to search the applicant name or body.
3. If the caller previously attempted one controlled send and receives exact proof, settle via existing claim-token function with sent and provider ID. If any uncertainty, put the previously claimed item into review with no provider ID and no automatic retry. Never use this adapter to authorize an initial message.
4. Production intakes remain off. Authoritative suppression/consent checks, restricted role grants, hosted controlled receipt with genuine Gmail behavior, provider error handling and retention proof remain required. No operator should send or retry solely from this file.

Google references: https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list and https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/get.
Run: node --test tests/lityfied-ack-gmail-reconcile.test.cjs
