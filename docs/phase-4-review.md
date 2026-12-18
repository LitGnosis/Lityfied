# Lityfied Studio · Phase 4 review and launch hold
Owner: Joey Sosa (@JoeyGotMeLit) · Lit Gnosis LLC.

This draft is stacked on the Phase 3 sandbox draft. Nothing in it merges, deploys, sends mail, changes billing/DNS, or enables customer data collection. If earlier phases are later merged or squashed, rebase or retarget this draft only with approval so unrelated changes do not go live.

## Portal
`/studio-licensing` is the buyer-facing entry for screening requests, IP licensing, commercial production, educator/library and wholesale inquiries. The old rights, press, commercial studio, events, and wholesale paths still work. A single brief adapts to the chosen path and requires separate adult and review-processing consent. No assets, children’s information, confidential material, payment data, marketing opt-in or acknowledgement email is collected/requested. Users can download the real press deck or open a deliberately unfilled email draft if online intake is off. An HTTP 202 only means recorded for review.

The new endpoint reuses the existing bounded, deduplicated Neon inquiry queue without a schema or dispatcher change. It requires both `ENABLE_LITYFIED_STUDIO_PORTAL=true` and the existing separately configured and approved `ENABLE_LITYFIED_INQUIRIES=true`, then calls the existing origin checks, payload validation and capacity guard. Five portal choices land in three existing queues; the stored brief has a routing label so commercial projects and schools are not confused with licensing or wholesale. No new accounts, contacts, or hidden automatic acknowledgments.

**Before activation:** approve the private review role and retention policy, verify the selected Neon database (do not apply or reuse settings by guessing), run one synthetic test in the approved isolated environment, and verify consent, origin, no-send behavior and operator access. Leave both intake settings unchanged in production.

## Media and member onboarding
- The Screening Network changes are independently testable. Keep only approved caption/timing assets online; multilingual metadata does not establish dubbing or caption coverage for third-party streams. See the media implementation note for scope and remaining asset-level checks.
- The five member emails are complete copy drafts only. Setup stays off. Enroll only verified adult members who separately agreed to receive marketing. Do not reuse inquiry consent, OTP recipients or a children's list. Before scheduling anything, verify destination links, identity, ownership, unsubscribe, suppression and sender compliance. The sequence does not authorize a communication.

## Approval after review
One approval to review is not permission to release. Any next action needs explicit written scope: decide which draft to review or merge, what environment to use, and whether to activate intake or automation. Keep money, production data, and active site configuration unchanged until then.

### Release preflight
Check the public homepage and all five email destinations signed out before scheduling. This PR verifies local review routes and cannot certify public availability. Leave publishing and onboarding on hold until the public routes and approved test environment pass.
