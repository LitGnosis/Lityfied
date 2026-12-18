import { createHmac, timingSafeEqual } from "node:crypto";
import Stripe from "stripe";

export const sandboxCatalog = {
  "sovereign-monthly": { env: "LITYFIED_SANDBOX_PRICE_SOVEREIGN_MONTHLY", interval: "month" },
  "sovereign-annual": { env: "LITYFIED_SANDBOX_PRICE_SOVEREIGN_ANNUAL", interval: "year" },
  "book-where-illusions-end": { env: "LITYFIED_SANDBOX_PRICE_BOOK_WHERE_ILLUSIONS_END", interval: null },
  "book-nice-gets-played": { env: "LITYFIED_SANDBOX_PRICE_BOOK_NICE_GETS_PLAYED", interval: null },
  "book-why-being-poor": { env: "LITYFIED_SANDBOX_PRICE_BOOK_WHY_BEING_POOR", interval: null },
  "book-lantern-valley": { env: "LITYFIED_SANDBOX_PRICE_BOOK_LANTERN_VALLEY", interval: null },
  "digital-audio": { env: "LITYFIED_SANDBOX_PRICE_DIGITAL_AUDIO", interval: null },
  "digital-workbook": { env: "LITYFIED_SANDBOX_PRICE_DIGITAL_WORKBOOK", interval: null },
  "merch": { env: "LITYFIED_SANDBOX_PRICE_MERCH", interval: null },
} as const;

export type SandboxSku = keyof typeof sandboxCatalog;
export type SandboxTier = "sovereign-monthly" | "sovereign-annual";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const mode = "lityfied-passport-sandbox-v1";
const stripeVersion = "2026-12-16.endive" as Stripe.LatestApiVersion;
const knownStatuses = new Set(["active", "trialing", "canceled", "incomplete", "incomplete_expired", "past_due", "paused", "unpaid"]);

export function isSandboxSku(value: unknown): value is SandboxSku {
  return typeof value === "string" && Object.hasOwn(sandboxCatalog, value);
}

export function isSandboxTier(value: unknown): value is SandboxTier {
  return value === "sovereign-monthly" || value === "sovereign-annual";
}

export function sandboxCheckoutBody(value: unknown): SandboxSku | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  return Object.keys(row).length === 1 && isSandboxSku(row.sku) ? row.sku : null;
}

export function signedInAccount(id: string): boolean {
  return uuid.test(id);
}

export function safeSandboxOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase().replace(/\.+$/, "");
    if (url.origin !== origin || url.username || url.password || url.pathname !== "/" || url.search || url.hash)
      return null;
    if (["lityfied.com", "litgnosis.com", "lityfied-web-render.onrender.com"].some((domain) => host === domain || host.endsWith("." + domain)))
      return null;
    if (url.protocol === "https:" && host === url.hostname) return url.origin;
    if (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(host)) return url.origin;
  } catch {
    return null;
  }
  return null;
}

export function stripeSandboxRequestTarget(req: Request, origin: string): boolean {
  try {
    const target = new URL(req.url);
    const expected = new URL(origin);
    // Ignore forwarded/untrusted host headers; both the framework URL and present Host must agree.
    const host = req.headers.get("host");
    return target.origin === origin && (!host || host.toLowerCase() === expected.host.toLowerCase());
  } catch {
    return false;
  }
}

export function configuredPrice(sku: SandboxSku, env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  const id = env[sandboxCatalog[sku].env];
  if (!id || !/^price_[A-Za-z0-9]{5,}$/.test(id)) return null;
  // Ambiguous env maps must not result in cross-grants or mispriced checkout.
  if (Object.entries(sandboxCatalog).some(([key, spec]) => key !== sku && env[spec.env] === id)) return null;
  return id;
}

export function usablePrice(price: Stripe.Price | null | undefined, sku: SandboxSku, expectedId: string, forSale = true): boolean {
  if (!price || price.id !== expectedId || price.livemode !== false || (forSale && !price.active)) return false;
  if (price.billing_scheme !== "per_unit" || !Number.isSafeInteger(price.unit_amount) || (price.unit_amount ?? 0) <= 0) return false;
  const interval = sandboxCatalog[sku].interval;
  return interval
    ? price.type === "recurring" && price.recurring?.interval === interval && price.recurring.interval_count === 1 && price.recurring.usage_type === "licensed"
    : price.type === "one_time" && !price.recurring;
}

export function stripeSandboxConfig(env: Readonly<Record<string, string | undefined>> = process.env) {
  const origin = safeSandboxOrigin(env.LITYFIED_SANDBOX_ORIGIN);
  const key = env.LITYFIED_SANDBOX_STRIPE_KEY;
  const bindingSecret = env.LITYFIED_SANDBOX_STRIPE_BINDING_SECRET;
  if (env.LITYFIED_SANDBOX_ENABLED !== "true" || !origin || !key || !/^(?:sk|rk)_test_[A-Za-z0-9]{8,}$/.test(key) ||
      !bindingSecret || bindingSecret.length < 32) return null;
  return { origin, key, bindingSecret };
}

export function stripeSandboxClient(testKey: string) {
  if (!/^(?:sk|rk)_test_[A-Za-z0-9]{8,}$/.test(testKey)) throw new Error("Sandbox Stripe client requires a test key");
  return new Stripe(testKey, { apiVersion: stripeVersion, maxNetworkRetries: 0, timeout: 5500 });
}

export function safeCheckoutUrl(session: Pick<Stripe.Checkout.Session, "id" | "url" | "livemode">): string | null {
  if (session.livemode !== false || !session.id.startsWith("cs_test_") || !session.url) return null;
  try {
    const url = new URL(session.url);
    return url.origin === "https://checkout.stripe.com" && !url.username && !url.password &&
      url.pathname === "/c/pay/" + session.id ? url.href : null;
  } catch {
    return null;
  }
}

function hmac(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function binding(secret: string, id: string, sku: SandboxSku, price: string): string {
  return hmac(secret, [mode, id, sku, price].join("\n"));
}

// ISO 3166-1 alpha-2 syntax only, not a claim of shipping coverage.
const countryCodes = new Set("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" "));

export function sandboxLocationEmail(code = process.env.LITYFIED_SANDBOX_TEST_LOCATION): string | undefined {
  if (!code?.trim()) return undefined;
  if (!countryCodes.has(code)) throw new Error("Invalid sandbox location code");
  return "test+location_" + code + "@example.com";
}

type ShippingCountry = Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry;

export function sandboxShippingCountries(sku: SandboxSku, raw = process.env.LITYFIED_SANDBOX_SHIP_COUNTRIES): ShippingCountry[] {
  if (!(sku.startsWith("book-") || sku === "merch") || !raw?.trim()) return [];
  const codes = raw.split(",").map((code) => code.trim());
  if (codes.length > 249 || codes.some((code) => !countryCodes.has(code))) throw new Error("Invalid sandbox country list");
  // Stripe applies its own current Checkout country support rules to this operator-approved list.
  return [...new Set(codes)] as ShippingCountry[];
}

export function sandboxCheckoutParams(sku: SandboxSku, price: string, id: string, origin: string, secret: string, options: { shippingCountries?: ShippingCountry[]; expiresAt?: number; locationEmail?: string } = {}) {
  const isMembership = isSandboxTier(sku);
  const metadata = {
    scope: mode, passport_account_id: id, passport_sku: sku, passport_price: price,
    passport_binding: binding(secret, id, sku, price),
  };
  const back = new URL("/sandbox/passport", origin);
  const data: Stripe.Checkout.SessionCreateParams = {
    mode: isMembership ? "subscription" : "payment",
    line_items: [{ price, quantity: 1 }],
    client_reference_id: id,
    adaptive_pricing: { enabled: true },
    success_url: back.href + "?checkout=success",
    cancel_url: back.href + "?checkout=canceled",
    metadata,
    integration_identifier: "lityfied_passport_sandbox_xfpkrtmb",
    ...(options.expiresAt ? { expires_at: options.expiresAt } : {}),
    ...(options.locationEmail && /^test\+location_[A-Z]{2}@example\.com$/.test(options.locationEmail)
      ? { customer_email: options.locationEmail } : {}),
    ...((sku.startsWith("book-") || sku === "merch") && options.shippingCountries?.length
      ? { shipping_address_collection: { allowed_countries: options.shippingCountries } } : {}),
    ...(isMembership ? { subscription_data: { metadata } } : {}),
  };
  return data;
}

export function sandboxCheckoutIdempotency(secret: string, id: string, sku: SandboxSku, price: string, now = Date.now()): string {
  return "lityfied-test-" + hmac(secret, [id, sku, price, Math.floor(now / 120_000)].join("\n"));
}

const object = (x: unknown): Record<string, unknown> | null =>
  x !== null && typeof x === "object" ? x as Record<string, unknown> : null;
function subscriptionId(x: unknown): string | null {
  const id = typeof x === "string" ? x : object(x)?.id;
  return typeof id === "string" && /^sub_[A-Za-z0-9]+$/.test(id) ? id : null;
}

export function stripeSubscriptionFromEvent(event: Stripe.Event): string | null {
  if (event.livemode !== false) return null;
  const data = object(event.data?.object);
  if (!data || data.livemode !== false) return null;
  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      return data.object === "subscription" ? subscriptionId(data.id) : null;
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
      return data.object === "checkout.session" && data.mode === "subscription" &&
        typeof data.id === "string" && data.id.startsWith("cs_test_") ? subscriptionId(data.subscription) : null;
    case "invoice.paid":
    case "invoice.payment_succeeded":
    case "invoice.payment_failed": {
      const parent = object(data.parent);
      const details = object(parent?.subscription_details);
      return data.object === "invoice"
        ? subscriptionId((parent?.type === "subscription_details" ? details?.subscription : null) ?? data.subscription)
        : null;
    }
    default:
      return null;
  }
}

export function subscriptionDecision(
  subscription: Stripe.Subscription,
  expectedId: string,
  secret: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): { id: string; tier: SandboxTier; status: string } | null {
  if (subscription.livemode !== false || subscription.id !== expectedId) return null;
  const metadata = subscription.metadata;
  if (metadata?.scope !== mode) return null;
  const { passport_account_id: id, passport_sku: tier, passport_price: price, passport_binding: proof } = metadata;
  if (!uuid.test(id) || !isSandboxTier(tier) || !/^price_[A-Za-z0-9]{5,}$/.test(price) || !/^[a-f0-9]{64}$/.test(proof)) return null;
  if (!timingSafeEqual(Buffer.from(proof, "hex"), Buffer.from(binding(secret, id, tier, price), "hex"))) return null;
  const item = subscription.items?.data[0];
  const eligible = configuredPrice(tier, env) === price && !subscription.items?.has_more &&
    subscription.items?.data.length === 1 && item?.quantity === 1 && usablePrice(item.price, tier, price, false);
  return {
    id, tier,
    status: eligible && knownStatuses.has(subscription.status) && !subscription.pause_collection
      ? subscription.status
      : "ineligible",
  };
}

export async function readBoundedText(req: Request, maxBytes: number): Promise<string> {
  const length = req.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > maxBytes)) throw new Error("Body too large");
  if (!req.body) throw new Error("No request body");
  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let received = 0;
  let text = "";
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      received += next.value.byteLength;
      if (received > maxBytes) throw new Error("Body too large");
      text += decoder.decode(next.value, { stream: true });
    }
    return text + decoder.decode();
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export function sandboxJson(value: Record<string, unknown>, status = 200): Response {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" },
  });
}
