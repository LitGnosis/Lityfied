import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { safeCheckoutUrl, type SandboxTier } from "./stripe-sandbox";
import { stripeSandboxPool } from "./stripe-sandbox-db";

type Reservation = { kind: "reserved"; key: string; expiresAt: number } |
  { kind: "resume"; url: string } | { kind: "conflict" };

type Attempt = {
  request_key: string; session_id: string | null; tier: SandboxTier; price_id: string;
  expires_epoch: string; pending: boolean;
};

export async function reserveSandboxMembership(
  dedicatedUrl: string,
  stripe: Stripe,
  account: string,
  tier: SandboxTier,
  price: string,
  poolFactory: typeof stripeSandboxPool = stripeSandboxPool,
): Promise<Reservation> {
  const client = await poolFactory(dedicatedUrl).connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '1800ms'");
    await client.query("SET LOCAL statement_timeout = '4000ms'");
    await client.query("SET LOCAL idle_in_transaction_session_timeout = '8000ms'");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [`lityfied-sandbox-membership:${account}`]);
    await client.query("INSERT INTO lityfied_sandbox.passport_accounts(account_id) VALUES ($1::uuid) ON CONFLICT (account_id) DO NOTHING", [account]);
    const active = await client.query(`
      SELECT subscription_id FROM lityfied_sandbox.subscriptions
      WHERE account_id = $1::uuid AND status IN ('active','trialing','incomplete','past_due','paused','unpaid','ineligible')
      LIMIT 1
    `, [account]);
    let result: Reservation | undefined;
    if (active.rows.length) result = { kind: "conflict" };

    if (!result) {
      const current = await client.query<Attempt>(`
        SELECT request_key::text, session_id, tier, price_id,
          floor(extract(epoch FROM expires_at))::text AS expires_epoch, expires_at > clock_timestamp() AS pending
        FROM lityfied_sandbox.subscription_checkout_attempts WHERE account_id = $1::uuid
      `, [account]);
      const previous = current.rows[0];
      if (previous?.session_id) {
        const session = await stripe.checkout.sessions.retrieve(previous.session_id);
        if (session.livemode !== false || session.id !== previous.session_id || session.mode !== "subscription" ||
            session.client_reference_id !== account) throw new Error("Sandbox Checkout ownership mismatch");
        if (session.status === "open") {
          const url = safeCheckoutUrl(session);
          result = previous.tier === tier && previous.price_id === price && url ? { kind: "resume", url } : { kind: "conflict" };
        } else if (session.status === "complete") {
          const subscription = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
          const matchedEnd = subscription && await client.query(`
            SELECT subscription_id FROM lityfied_sandbox.subscriptions
            WHERE account_id = $1::uuid AND subscription_id = $2
              AND status IN ('canceled','incomplete_expired')
          `, [account, subscription]);
          if (!matchedEnd || !matchedEnd.rows.length) result = { kind: "conflict" };
        } else if (session.status !== "expired") {
          throw new Error("Unresolved sandbox Checkout state");
        }
      } else if (previous?.pending) {
        result = previous.tier === tier && previous.price_id === price
          ? { kind: "reserved", key: previous.request_key, expiresAt: Number(previous.expires_epoch) }
          : { kind: "conflict" };
      }
      if (!result) {
        const key = randomUUID();
        const written = await client.query<{ expires_epoch: string }>(`
          INSERT INTO lityfied_sandbox.subscription_checkout_attempts
            (account_id, request_key, session_id, tier, price_id, expires_at)
          VALUES ($1::uuid, $2::uuid, NULL, $3, $4, date_trunc('second', clock_timestamp() + interval '45 minutes'))
          ON CONFLICT (account_id) DO UPDATE SET request_key = EXCLUDED.request_key, session_id = NULL,
            tier = EXCLUDED.tier, price_id = EXCLUDED.price_id, expires_at = EXCLUDED.expires_at
          RETURNING floor(extract(epoch FROM expires_at))::text AS expires_epoch
        `, [account, key, tier, price]);
        result = { kind: "reserved", key, expiresAt: Number(written.rows[0]?.expires_epoch) };
      }
    }

    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function saveSandboxMembershipSession(
  dedicatedUrl: string,
  account: string,
  key: string,
  sessionId: string,
  poolFactory: typeof stripeSandboxPool = stripeSandboxPool,
): Promise<boolean> {
  if (!/^cs_test_[A-Za-z0-9]+$/.test(sessionId)) return false;
  const result = await poolFactory(dedicatedUrl).query(`
    UPDATE lityfied_sandbox.subscription_checkout_attempts
    SET session_id = $3
    WHERE account_id = $1::uuid AND request_key = $2::uuid
      AND (session_id IS NULL OR session_id = $3)
      AND expires_at > clock_timestamp()
  `, [account, key, sessionId]);
  return result.rowCount === 1;
}
