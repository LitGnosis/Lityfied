import assert from "node:assert/strict";
import { test } from "node:test";
import type Stripe from "stripe";
import type { Pool } from "@neondatabase/serverless";
import { reserveSandboxMembership, saveSandboxMembershipSession } from "../lib/stripe-sandbox-membership";
import {
  configuredPrice,
  readBoundedText,
  safeCheckoutUrl,
  safeSandboxOrigin,
  sandboxCheckoutBody,
  sandboxCheckoutIdempotency,
  sandboxCheckoutParams,
  sandboxLocationEmail,
  sandboxShippingCountries,
  stripeSandboxClient,
  stripeSandboxConfig,
  stripeSandboxRequestTarget,
  stripeSubscriptionFromEvent,
  subscriptionDecision,
  usablePrice,
} from "../lib/stripe-sandbox";

const origin = "http://localhost:3333";
const secret = "local fixture HMAC not a credential for any account";
const account = "bc955046-3112-4234-af9b-63da362eaeea";
const monthly = "price_MonthlyFixture";
const annual = "price_AnnualFixture";
const once = "price_OnceFixture";
const prices = {
  LITYFIED_SANDBOX_PRICE_SOVEREIGN_MONTHLY: monthly,
  LITYFIED_SANDBOX_PRICE_SOVEREIGN_ANNUAL: annual,
  LITYFIED_SANDBOX_PRICE_BOOK_LANTERN_VALLEY: once,
};
const monthlyPrice = {
  id: monthly, livemode: false, type: "recurring", billing_scheme: "per_unit", unit_amount: 100,
  active: true, recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
} as Stripe.Price;
const subscription = {
  id: "sub_TestSub1", object: "subscription", livemode: false, status: "active",
  metadata: sandboxCheckoutParams("sovereign-monthly", monthly, account, origin, secret).metadata,
  items: { has_more: false, data: [{ quantity: 1, price: monthlyPrice }] },
} as unknown as Stripe.Subscription;
const event = (type: string, data: any, live = false) => ({
  id: "evt_fixture", object: "event", type, livemode: live, data: { object: data },
}) as Stripe.Event;

test("disabled, malformed, production, and spoofed host configs fail closed", () => {
  const testKey = "sk_" + "test_" + "fixtureDoesNotConnect";
  const env = { LITYFIED_SANDBOX_ENABLED: "true", LITYFIED_SANDBOX_ORIGIN: origin,
    LITYFIED_SANDBOX_STRIPE_KEY: testKey, LITYFIED_SANDBOX_STRIPE_BINDING_SECRET: secret };
  assert.equal(stripeSandboxConfig(env)?.origin, origin);
  assert.equal(stripeSandboxConfig({ ...env, LITYFIED_SANDBOX_ENABLED: "false" }), null);
  assert.equal(stripeSandboxConfig({ ...env, LITYFIED_SANDBOX_STRIPE_KEY: testKey.replace("_test_", "_live_") }), null);
  assert.equal(stripeSandboxConfig({ ...env, LITYFIED_SANDBOX_STRIPE_BINDING_SECRET: "short" }), null);
  for (const value of ["https://lityfied.com", "https://www.lityfied.com", "https://lityfied.com.", "https://litgnosis.com",
    "https://lityfied-web-render.onrender.com", "https://sandbox.example.org/path", "http://sandbox.example.org", "https://staff@sandbox.example.org"]) {
    assert.equal(safeSandboxOrigin(value), null, value);
  }
  assert.equal(stripeSandboxRequestTarget(new Request(origin + "/stripe", { headers: { host: "attacker.example" } }), origin), false);
  assert.equal(stripeSandboxRequestTarget(new Request("http://attacker.example/stripe", { headers: { host: "localhost:3333" } }), origin), false);
  assert.equal(stripeSandboxRequestTarget(new Request(origin + "/stripe", { headers: { host: "localhost:3333" } }), origin), true);
});

test("allowlist only accepts one valid SKU; client amounts, Price IDs and return URLs are refused", () => {
  assert.equal(sandboxCheckoutBody({ sku: "sovereign-monthly" }), "sovereign-monthly");
  for (const body of [null, "merch", [{ sku: "merch" }], { sku: "__proto__" }, { sku: once },
    { sku: "merch", amount: 1 }, { sku: "merch", priceId: once }, { sku: "merch", redirect: "https://example.org" }]) {
    assert.equal(sandboxCheckoutBody(body), null);
  }
  assert.equal(configuredPrice("book-lantern-valley", prices), once);
  assert.equal(configuredPrice("book-lantern-valley", { ...prices, LITYFIED_SANDBOX_PRICE_MERCH: once }), null);
  assert.equal(configuredPrice("digital-workbook", prices), null);
});

test("server verifies Price mode, currency amount, active state, and billing interval", () => {
  assert.equal(usablePrice(monthlyPrice, "sovereign-monthly", monthly), true);
  assert.equal(usablePrice({ ...monthlyPrice, livemode: true }, "sovereign-monthly", monthly), false);
  assert.equal(usablePrice(monthlyPrice, "sovereign-annual", monthly), false);
  assert.equal(usablePrice(monthlyPrice, "merch", monthly), false);
  assert.equal(usablePrice({ ...monthlyPrice, active: false }, "sovereign-monthly", monthly), false);
  assert.equal(usablePrice({ ...monthlyPrice, active: false }, "sovereign-monthly", monthly, false), true);
  assert.equal(usablePrice({ ...monthlyPrice, unit_amount: 0 }, "sovereign-monthly", monthly), false);
  assert.equal(usablePrice({ ...monthlyPrice, recurring: { ...monthlyPrice.recurring!, usage_type: "metered" } }, "sovereign-monthly", monthly), false);
});

test("sessions are configured for approved fixed items and Adaptive Pricing, with same-origin return", () => {
  const sub = sandboxCheckoutParams("sovereign-monthly", monthly, account, origin, secret);
  assert.equal(sub.mode, "subscription");
  assert.deepEqual(sub.line_items, [{ price: monthly, quantity: 1 }]);
  assert.equal(sub.adaptive_pricing?.enabled, true);
  assert.equal(sub.success_url, origin + "/sandbox/passport?checkout=success");
  assert.equal(sub.cancel_url, origin + "/sandbox/passport?checkout=canceled");
  assert.equal(sub.subscription_data?.metadata?.passport_account_id, account);
  assert.equal(Object.hasOwn(sub, "payment_method_types"), false);
  assert.equal(sandboxCheckoutParams("merch", once, account, origin, secret).mode, "payment");
  assert.equal(sandboxCheckoutParams("merch", once, account, origin, secret).subscription_data, undefined);
  assert.equal(sandboxCheckoutIdempotency(secret, account, "merch", once, 1000), sandboxCheckoutIdempotency(secret, account, "merch", once, 2000));
  assert.notEqual(sandboxCheckoutIdempotency(secret, account, "merch", once, 1000), sandboxCheckoutIdempotency(secret, account, "merch", once, 123456));
  assert.equal(safeCheckoutUrl({ id: "cs_test_abc", livemode: false, url: "https://checkout.stripe.com/c/pay/cs_test_abc#x" }),
    "https://checkout.stripe.com/c/pay/cs_test_abc#x");
  assert.equal(safeCheckoutUrl({ id: "cs_test_abc", livemode: false, url: "https://checkout.stripe.com.evil.example/c/pay/cs_test_abc" }), null);
  assert.equal(safeCheckoutUrl({ id: "cs_live_abc", livemode: true, url: "https://checkout.stripe.com/c/pay/cs_live_abc" }), null);
});

test("events use only fresh test subscription IDs, not event claims of entitlement", () => {
  assert.equal(stripeSubscriptionFromEvent(event("customer.subscription.updated", subscription)), subscription.id);
  assert.equal(stripeSubscriptionFromEvent(event("customer.subscription.deleted", { ...subscription, status: "canceled" })), subscription.id);
  assert.equal(stripeSubscriptionFromEvent(event("customer.subscription.updated", subscription, true)), null);
  assert.equal(stripeSubscriptionFromEvent(event("customer.subscription.updated", { ...subscription, livemode: true })), null);
  const checkout = { object: "checkout.session", livemode: false, id: "cs_test_fixture", mode: "subscription", subscription: subscription.id, payment_status: "unpaid" };
  assert.equal(stripeSubscriptionFromEvent(event("checkout.session.completed", checkout)), subscription.id);
  assert.equal(stripeSubscriptionFromEvent(event("checkout.session.async_payment_succeeded", checkout)), subscription.id);
  assert.equal(stripeSubscriptionFromEvent(event("checkout.session.completed", { ...checkout, mode: "payment" })), null);
  assert.equal(stripeSubscriptionFromEvent(event("invoice.payment_failed", { object: "invoice", livemode: false, parent: {
    type: "subscription_details", subscription_details: { subscription: subscription.id },
  } })), subscription.id);
});

test("subscription reconciliation requires app-issued, account- and price-bound metadata", () => {
  assert.deepEqual(subscriptionDecision(subscription, subscription.id, secret, prices),
    { id: account, tier: "sovereign-monthly", status: "active" });
  for (const status of ["incomplete", "past_due", "paused", "unpaid", "canceled"] as const)
    assert.equal(subscriptionDecision({ ...subscription, status }, subscription.id, secret, prices)?.status, status);
  assert.equal(subscriptionDecision({ ...subscription, metadata: { ...subscription.metadata, passport_account_id: "6a750e52-8b46-492e-9fc5-c4bd5cce83f2" } },
    subscription.id, secret, prices), null);
  assert.equal(subscriptionDecision({ ...subscription, livemode: true }, subscription.id, secret, prices), null);
  assert.equal(subscriptionDecision(subscription, "sub_SomeoneElse", secret, prices), null);
  assert.equal(subscriptionDecision(subscription, subscription.id, secret, {})?.status, "ineligible");
  assert.equal(subscriptionDecision({ ...subscription, items: { ...subscription.items, has_more: true } },
    subscription.id, secret, prices)?.status, "ineligible");
});

test("Stripe SDK verifies raw-body signature and rejects altered or expired test envelopes", () => {
  const stripe = stripeSandboxClient("sk_" + "test_" + "fixtureDoesNotConnect");
  const hookSecret = "local only, no Dashboard destination";
  const raw = JSON.stringify(event("customer.subscription.updated", subscription));
  const header = stripe.webhooks.generateTestHeaderString({ payload: raw, secret: hookSecret });
  assert.equal(stripe.webhooks.constructEvent(raw, header, hookSecret, 300).livemode, false);
  assert.throws(() => stripe.webhooks.constructEvent(raw + " ", header, hookSecret, 300));
  const old = stripe.webhooks.generateTestHeaderString({ payload: raw, secret: hookSecret, timestamp: Math.floor(Date.now() / 1000) - 310 });
  assert.throws(() => stripe.webhooks.constructEvent(raw, old, hookSecret, 300));
});

test("read-only in-process fixtures enforce request body bounds", async () => {
  const small = new Request(origin, { method: "POST", body: "hello" });
  assert.equal(await readBoundedText(small, 5), "hello");
  const big = new Request(origin, { method: "POST", body: "hello" });
  await assert.rejects(readBoundedText(big, 4));
});

test("shipping is opt-in for physical SKUs; currency simulation only uses the provider's test alias", () => {
  const allowed = sandboxShippingCountries("book-lantern-valley", "US,FR,US");
  assert.deepEqual(allowed, ["US", "FR"]);
  assert.deepEqual(sandboxShippingCountries("digital-audio", "US,FR"), []);
  assert.deepEqual(sandboxShippingCountries("merch", ""), []);
  assert.throws(() => sandboxShippingCountries("merch", "ZZ"));
  assert.equal(sandboxLocationEmail("FR"), "test+location_FR@example.com");
  assert.equal(sandboxLocationEmail(""), undefined);
  assert.throws(() => sandboxLocationEmail("fr"));
  assert.throws(() => sandboxLocationEmail("ZZ"));
  const opts = { shippingCountries: allowed, locationEmail: sandboxLocationEmail("FR") };
  assert.deepEqual(sandboxCheckoutParams("book-lantern-valley", once, account, origin, secret, opts).shipping_address_collection, { allowed_countries: ["US", "FR"] });
  assert.equal(sandboxCheckoutParams("digital-audio", once, account, origin, secret, opts).shipping_address_collection, undefined);
  assert.equal(sandboxCheckoutParams("merch", once, account, origin, secret, opts).customer_email, "test+location_FR@example.com");
  assert.equal(sandboxCheckoutParams("merch", once, account, origin, secret, { locationEmail: "real@example.net" }).customer_email, undefined);
});

test("atomic reservation admits one tier, retries one key, and refuses a completed Checkout until reconciliation", async () => {
  type Row = { request_key: string; session_id: string | null; tier: string; price_id: string; expires_epoch: string; pending: boolean };
  let row: Row | undefined;
  let tail = Promise.resolve();
  let inserts = 0;
  let ended = false;
  const baseResult = { rowCount: 0, rows: [] };
  const pool = {
    connect: async () => {
      let unlock: (() => void) | undefined;
      return {
        query: async (raw: string, inputs: string[] = []) => {
          const statement = raw.trim();
          if (statement.startsWith("SELECT pg_advisory_xact_lock")) {
            const before = tail;
            tail = new Promise<void>((resolve) => { unlock = resolve; });
            await before;
          } else if (/^COMMIT|^ROLLBACK/.test(statement)) {
            unlock?.();
          } else if (statement.startsWith("SELECT request_key::text")) {
            return { rows: row ? [row] : [] };
          } else if (/^INSERT INTO lityfied_sandbox.subscription_checkout_attempts/.test(statement)) {
            inserts++;
            row = { request_key: inputs[1], session_id: null, tier: inputs[2], price_id: inputs[3], expires_epoch: "2000000000", pending: true };
            return { rows: [{ expires_epoch: row.expires_epoch }] };
          } else if (statement.includes("status IN ('canceled','incomplete_expired')")) {
            return { rows: ended ? [{ subscription_id: "sub_Fixture" }] : [] };
          }
          return baseResult;
        },
        release() { return undefined; },
      };
    },
    query: async (_statement: string, args: string[]) => {
      if (!row || row.request_key !== args[1] || (row.session_id !== null && row.session_id !== args[2])) return baseResult;
      row.session_id = args[2];
      return { rowCount: 1, rows: [] };
    },
  } as unknown as Pool;
  const factory = () => pool;
  let state = "open";
  const stripe = { checkout: { sessions: { retrieve: async (id: string) => ({
    id, client_reference_id: account, mode: "subscription", livemode: false, status: state,
    subscription: "sub_Fixture", url: "https://checkout.stripe.com/c/pay/" + id,
  }) } } } as unknown as Stripe;
  const [one, two] = await Promise.all([
    reserveSandboxMembership("fixture-only", stripe, account, "sovereign-monthly", monthly, factory),
    reserveSandboxMembership("fixture-only", stripe, account, "sovereign-annual", annual, factory),
  ]);
  assert.equal(one.kind, "reserved");
  assert.equal(two.kind, "conflict");
  assert.equal(inserts, 1);
  if (one.kind !== "reserved") throw new Error("Unexpected test reservation");
  assert.deepEqual(await reserveSandboxMembership("fixture-only", stripe, account, "sovereign-monthly", monthly, factory), one);
  assert.equal(await saveSandboxMembershipSession("fixture-only", account, "wrong-key", "cs_test_First", factory), false);
  assert.equal(await saveSandboxMembershipSession("fixture-only", account, one.key, "cs_test_First", factory), true);
  assert.deepEqual(await reserveSandboxMembership("fixture-only", stripe, account, "sovereign-monthly", monthly, factory),
    { kind: "resume", url: "https://checkout.stripe.com/c/pay/cs_test_First" });
  state = "complete";
  assert.equal((await reserveSandboxMembership("fixture-only", stripe, account, "sovereign-annual", annual, factory)).kind, "conflict");
  ended = true;
  assert.equal((await reserveSandboxMembership("fixture-only", stripe, account, "sovereign-annual", annual, factory)).kind, "reserved");
  assert.equal(inserts, 2);
});
