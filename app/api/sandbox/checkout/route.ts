import { passportSandboxDatabaseUrl, passportSandboxIdentity, passportSandboxOrigin } from "@/lib/passport-sandbox";
import { reserveSandboxMembership, saveSandboxMembershipSession } from "@/lib/stripe-sandbox-membership";
import {
  configuredPrice,
  isSandboxTier,
  readBoundedText,
  safeCheckoutUrl,
  sandboxCheckoutBody,
  sandboxCheckoutIdempotency,
  sandboxCheckoutParams,
  sandboxJson,
  sandboxLocationEmail,
  sandboxShippingCountries,
  signedInAccount,
  stripeSandboxClient,
  stripeSandboxConfig,
  stripeSandboxRequestTarget,
  usablePrice,
} from "@/lib/stripe-sandbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  if (process.env.LITYFIED_SANDBOX_ENABLED !== "true") return sandboxJson({ error: "Not found." }, 404);
  const config = stripeSandboxConfig();
  if (!config) return sandboxJson({ error: "Sandbox Checkout is not configured." }, 503);
  if (!stripeSandboxRequestTarget(req, config.origin) ||
      req.headers.get("origin") !== config.origin || passportSandboxOrigin(req) !== config.origin)
    return sandboxJson({ error: "Checkout origin rejected." }, 403);
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type") ?? ""))
    return sandboxJson({ error: "Send a JSON object with one SKU." }, 400);

  let id: string;
  try {
    const account = await passportSandboxIdentity(req);
    if (!account || !signedInAccount(account.id)) return sandboxJson({ error: "Sign in to the sandbox first." }, 401);
    id = account.id;
  } catch {
    return sandboxJson({ error: "Sandbox sign-in is temporarily unavailable." }, 503);
  }

  let sku;
  try {
    sku = sandboxCheckoutBody(JSON.parse(await readBoundedText(req, 1024)));
  } catch {
    return sandboxJson({ error: "Send a JSON object with one valid SKU." }, 400);
  }
  if (!sku) return sandboxJson({ error: "Unknown sandbox SKU." }, 400);
  const priceId = configuredPrice(sku);
  if (!priceId) return sandboxJson({ error: "This sandbox SKU has no configured test price." }, 503);
  const dedicatedUrl = passportSandboxDatabaseUrl();
  if (!dedicatedUrl) return sandboxJson({ error: "Sandbox database is not configured." }, 503);
  const stripe = stripeSandboxClient(config.key);

  try {
    const price = await stripe.prices.retrieve(priceId);
    if (!usablePrice(price, sku, priceId))
      return sandboxJson({ error: "This sandbox SKU does not have a valid active test price." }, 503);
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (code === "resource_missing") return sandboxJson({ error: "This sandbox SKU does not have a valid active test price." }, 503);
    return sandboxJson({ error: "Stripe sandbox price lookup failed." }, 502);
  }

  let shippingCountries;
  let locationEmail;
  try {
    shippingCountries = sandboxShippingCountries(sku);
    locationEmail = sandboxLocationEmail();
  } catch {
    return sandboxJson({ error: "Sandbox test-country configuration is invalid." }, 503);
  }

  let reservation: { key: string; expiresAt: number } | null = null;
  if (isSandboxTier(sku)) {
    try {
      const outcome = await reserveSandboxMembership(dedicatedUrl, stripe, id, sku, priceId);
      if (outcome.kind === "conflict") return sandboxJson({ error: "A sandbox subscription or pending Checkout already exists." }, 409);
      if (outcome.kind === "resume") return sandboxJson({ url: outcome.url });
      reservation = outcome;
    } catch {
      return sandboxJson({ error: "Sandbox subscription checks are temporarily unavailable." }, 503);
    }
  }

  try {
    const session = await stripe.checkout.sessions.create(
      sandboxCheckoutParams(sku, priceId, id, config.origin, config.bindingSecret, {
        shippingCountries, locationEmail, expiresAt: reservation?.expiresAt,
      }),
      { idempotencyKey: reservation ? "lityfied-test-membership-" + reservation.key :
        sandboxCheckoutIdempotency(config.bindingSecret, id, sku, priceId) },
    );
    const url = safeCheckoutUrl(session);
    if (!url || session.status !== "open" || session.client_reference_id !== id) return sandboxJson({ error: "Stripe did not return an open sandbox Checkout link." }, 502);
    if (reservation && (reservation.expiresAt !== session.expires_at ||
      !await saveSandboxMembershipSession(dedicatedUrl, id, reservation.key, session.id)))
      return sandboxJson({ error: "Sandbox Checkout could not be recorded. Retry the same tier." }, 503);
    return sandboxJson({ url });
  } catch {
    return sandboxJson({ error: "Stripe sandbox Checkout could not start. Please try again." }, 502);
  }
}
