# Studio & Licensing: independent, email-only review
This draft ports the reviewed Phase 4 studio portal and byte-identical eight-page press deck from #161 onto the Render production branch after #162, without pulling in the Phase 2/3 stack. It adds discovery links from existing Press and Licensing pages, without changing their existing content or intake controls.

This slice never renders a form or client script, never collects data, and has no new API, configuration flag, provider call, or database migration. The contact button opens a visitor-controlled email draft with a generic subject, and does not send anything. Browser form submissions are also blocked by the portal's CSP. Future opt-in collection would require separate approval and isolated queue/retention review.

Out of scope: watch player and captions, onboarding, membership, payments, live settings, merges and deployments. Original #159–161 remain unchanged.
