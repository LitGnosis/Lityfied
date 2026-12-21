# Studio intake and QA

Public path after release is /studio-pilot/brief.html. No persistent intake or automated email. Sales reviews the buyer's email, verifies capacity, territory, voice and asset rights and obtains a written scope before any billing. Confirm referral ownership separately. The calculator gives estimates only. Published base packages remain unchanged.

## Sandbox rehearsal

1. Run node --test tests/studio-pilot.test.mjs and npm run build on Node 24 with the repository lockfile. Verify the Commercial Studio link, back navigation, clipboard fallback and all nine combinations at 320, 390, 768 and 1440px. Do not use real client information.
2. Use an isolated QA deployment with a disposable Neon database. Apply sandbox.sql there only. Keep STUDIO_PILOT unset everywhere else. Set STUDIO_PILOT=sandbox, STUDIO_TEST_DATABASE, STUDIO_TEST_ORIGIN (HTTPS without trailing slash), STUDIO_TEST_KEY (sandbox secret), STUDIO_TEST_WEBHOOK (sandbox signing secret) using private environment settings. Never log bearer keys. Use Stripe Tax test settings and confirm the tax category and registrations first.
3. Register checkout.session.completed and checkout.session.async_payment_succeeded in that sandbox at /api/studio-pilot/webhook. Seed a dummy project using the SQL below. Only the operator sets an approved partner. Never seed from query parameters. Use a fresh project for expired sessions.
   
   INSERT INTO studio_qa(plan,terms,partner) VALUES ('anime','full','demo') RETURNING id,access_key;

4. Open /studio-pilot/workspace.html and paste the temporary key privately. Open test checkout, use Stripe test data, then re-enter the key after redirect. Require script stage, 75715 paid subtotal and 15143 proposed credit in cents. Replay the event and require one unchanged record. Request a revision twice and verify the second request conflicts. A second project key must not see the first project. Update stage in the disposable database to storyboard, render and delivered after simulated approval, clearing revision only after resolution.
5. Repeat with orbit/monthly. Verify test subscription creation and first payment only. Cancel the test subscription in sandbox and remove test endpoint after QA. Disable flag, drop disposable database and revert the Studio link to roll back.

## Release limits

No live key path. No automatic payouts, customer uploads, master delivery, balance collection, automated agency attribution, refunds, disputes or recurring invoice processing. Require authenticated tenant membership, protected files, payment reconciliation, no duplicate credits, privacy review and signed partner/retainer terms before any live implementation. Do not reuse QA access keys or the QA table for real clients.
