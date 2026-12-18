import { stripeSandboxPool } from "@/lib/stripe-sandbox-db";
import { passportSandboxDatabaseUrl, passportSandboxWebhookHost } from "@/lib/passport-sandbox";
import {
  readBoundedText,
  sandboxJson,
  stripeSandboxClient,
  stripeSandboxConfig,
  stripeSandboxRequestTarget,
  stripeSubscriptionFromEvent,
  subscriptionDecision,
} from "@/lib/stripe-sandbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  if (process.env.LITYFIED_SANDBOX_ENABLED !== "true") return sandboxJson({ error: "Not found." }, 404);
  const config = stripeSandboxConfig();
  const signingSecret = process.env.LITYFIED_SANDBOX_STRIPE_WEBHOOK_SECRET;
  const url = passportSandboxDatabaseUrl();
  if (!config || !url || !signingSecret || !/^whsec_[A-Za-z0-9_]{12,}$/.test(signingSecret))
    return sandboxJson({ error: "Sandbox webhook is not configured." }, 503);
  // Stripe is a server-to-server caller and sends no browser Origin.
  if (passportSandboxWebhookHost(req) !== config.origin || !stripeSandboxRequestTarget(req, config.origin)) return sandboxJson({ error: "Sandbox host rejected." }, 403);
  const signature = req.headers.get("stripe-signature");
  if (!signature || signature.length > 4096) return sandboxJson({ error: "Missing or invalid webhook signature." }, 400);
  const stripe = stripeSandboxClient(config.key);
  let event;
  try {
    event = stripe.webhooks.constructEvent(await readBoundedText(req, 256_000), signature, signingSecret, 300);
  } catch {
    return sandboxJson({ error: "Invalid webhook signature or body." }, 400);
  }

  if (event.livemode !== false || event.account) return sandboxJson({ error: "Only dedicated sandbox account events are accepted." }, 400);
  const id = stripeSubscriptionFromEvent(event);
  // One-time Checkout can be exercised, but intentionally never fulfills or sends any email.
  if (!id) return sandboxJson({ received: true, acted: false });

  try {
    const client = await stripeSandboxPool(url).connect();
    try {
      await client.query("BEGIN");
      await client.query("SET LOCAL lock_timeout = '1800ms'");
      await client.query("SET LOCAL statement_timeout = '4000ms'");
      await client.query("SET LOCAL idle_in_transaction_session_timeout = '8000ms'");
      // Never trust event delivery order. Serialize fresh provider read plus database write per subscription.
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [`lityfied-sandbox-stripe:${id}`]);
      const current = await stripe.subscriptions.retrieve(id);
      if (current.livemode !== false || current.id !== id) {
        await client.query("ROLLBACK");
        return sandboxJson({ error: "Unexpected Stripe mode or resource." }, 400);
      }
      const update = subscriptionDecision(current, id, config.bindingSecret);
      let acted = false;
      if (update) {
        const result = await client.query(`
          INSERT INTO lityfied_sandbox.subscriptions (account_id, subscription_id, tier, status, observed_at)
          SELECT account_id, $2, $3, $4, clock_timestamp() FROM lityfied_sandbox.passport_accounts WHERE account_id = $1::uuid
          ON CONFLICT (subscription_id) DO UPDATE SET status = EXCLUDED.status, observed_at = EXCLUDED.observed_at
          WHERE lityfied_sandbox.subscriptions.account_id = EXCLUDED.account_id
            AND lityfied_sandbox.subscriptions.tier = EXCLUDED.tier
        `, [update.id, id, update.tier, update.status]);
        acted = result.rowCount === 1;
        if (!acted) {
          // A signed, app-owned subscription should never map to an absent or changed account.
          await client.query("ROLLBACK");
          return sandboxJson({ error: "Sandbox subscription mapping conflict." }, 409);
        }
      } else {
        // An unrelated test subscription is ignored. If we already had a mapping, invalidated metadata cannot retain access.
        const result = await client.query(`
          UPDATE lityfied_sandbox.subscriptions SET status = 'ineligible', observed_at = clock_timestamp()
          WHERE subscription_id = $1
        `, [id]);
        acted = result.rowCount === 1;
      }
      await client.query("COMMIT");
      return sandboxJson({ received: true, acted });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } catch {
    // Do not acknowledge a transient provider/database failure. Stripe can safely replay this event.
    return sandboxJson({ error: "Sandbox subscription reconciliation failed. Retry later." }, 503);
  }
}
