// Server-only, deliberately unmounted sandbox reference. No provider fulfillment.
import { randomUUID } from 'node:crypto';

const SKU = 'WRAPPED-BOOK-QA';
const UNIT = 1000;
const SHIPPING = 500;
const COUNTRY = 'US';
const CURRENCY = 'usd';
const ORIGIN = 'https://litgnosis.com';
const SESSION = /^cs_test_[A-Za-z0-9]+$/;
const PAYMENT = /^pi_[A-Za-z0-9]+$/;
const EVENT = /^evt_[A-Za-z0-9]+$/;
const ID = /^[A-Za-z0-9_-]{8,80}$/;
const PAID_EVENTS = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);

function requireThat(ok, reason) {
  if (!ok) throw new Error(reason);
}

export function createSandboxCheckout({env, makeStripeClient, orders, now = Date.now}) {
  // Never pass process.env through a frontend build or mount this on production.
  requireThat(env.NODE_ENV !== 'production' && env.LG_EMBEDDED_CHECKOUT === 'sandbox'
    && /^sk_test_[A-Za-z0-9]+$/.test(env.LG_STRIPE_TEST_SECRET ?? '')
    && /^whsec_[A-Za-z0-9]+$/.test(env.LG_STRIPE_TEST_WEBHOOK_SECRET ?? ''),
    'Sandbox checkout disabled');
  const stripe = makeStripeClient(env.LG_STRIPE_TEST_SECRET, {
    apiVersion: '2026-12-16.endive',
    maxNetworkRetries: 2,
  });

  async function create({owner, requestId, sku, quantity, country}) {
    // owner comes from server authentication, not from customer input.
    requireThat(typeof owner === 'string' && ID.test(owner)
      && typeof requestId === 'string' && ID.test(requestId), 'Missing checkout ownership');
    requireThat(sku === SKU && country === COUNTRY && Number.isInteger(quantity)
      && quantity >= 1 && quantity <= 5, 'Unsupported cart or destination');
    const stored = await orders.reserve({
      owner, requestId, sku, quantity, country, currency: CURRENCY, unit: UNIT,
      shipping: SHIPPING, id: randomUUID(),
      expires: Math.floor(now() / 1000) + 2 * 60 * 60,
    });
    requireThat(stored.owner === owner && stored.requestId === requestId
      && stored.sku === sku && stored.quantity === quantity && stored.country === country
      && stored.currency === CURRENCY && stored.unit === UNIT && stored.shipping === SHIPPING,
      'Immutable intent conflict');
    requireThat(!stored.paymentId, 'Intent already paid');
    requireThat(stored.expires - Math.floor(now() / 1000) >= 31 * 60, 'Intent expired; start a new one');
    const params = {
      adaptive_pricing: {enabled: false},
      mode: 'payment',
      ui_mode: 'embedded_page',
      redirect_on_completion: 'never',
      integration_identifier: 'lg_merch_qa_kqvpmsax',
      expires_at: stored.expires,
      client_reference_id: stored.id,
      metadata: {checkout_contract: 'lg-merch-qa-v1', order_id: stored.id},
      billing_address_collection: 'required',
      shipping_address_collection: {allowed_countries: [COUNTRY]},
      shipping_options: [{shipping_rate_data: {
        type: 'fixed_amount', display_name: 'Sandbox standard shipping',
        fixed_amount: {amount: SHIPPING, currency: CURRENCY},
      }}],
      line_items: [{quantity, price_data: {
        currency: CURRENCY, unit_amount: UNIT,
        product_data: {name: 'Reference book (sandbox only; no shipment)'},
      }}],
    };
    const session = stored.sessionId
      ? await stripe.checkout.sessions.retrieve(stored.sessionId)
      : await stripe.checkout.sessions.create(params, {idempotencyKey: 'lg-merch-qa-v1:' + stored.id});
    assertBinding(session, stored);
    requireThat(session.status === 'open' && typeof session.client_secret === 'string'
      && session.client_secret.startsWith(session.id + '_secret_'), 'Session is not open');
    await orders.bindSession({id: stored.id, owner, sessionId: session.id});
    // HTTP adapter: only return to authenticated owner, Cache-Control: no-store; do not log.
    return {orderId: stored.id, clientSecret: session.client_secret};
  }

  function assertBinding(session, order) {
    requireThat(session?.livemode === false && SESSION.test(session.id ?? '')
      && (!order.sessionId || order.sessionId === session.id)
      && session.mode === 'payment' && session.ui_mode === 'embedded_page'
      && session.client_reference_id === order.id
      && session.metadata?.checkout_contract === 'lg-merch-qa-v1'
      && session.metadata?.order_id === order.id && session.currency === order.currency
      && session.amount_subtotal === order.unit * order.quantity
      && session.amount_total === order.unit * order.quantity + order.shipping
      && session.total_details?.amount_shipping === order.shipping,
      'Checkout session does not match stored intent');
  }

  async function readStatus({owner, orderId}) {
    requireThat(typeof owner === 'string' && ID.test(owner)
      && typeof orderId === 'string' && ID.test(orderId), 'Missing checkout ownership');
    const order = await orders.getOrder(orderId);
    requireThat(order?.owner === owner, 'Order not found');
    return {state: order.paymentId ? 'sandbox_payment_verified' : 'awaiting_verified_payment'};
  }

  async function acceptWebhook({rawBody, signature}) {
    requireThat(Buffer.isBuffer(rawBody) && rawBody.length <= 256 * 1024
      && typeof signature === 'string' && signature.length > 0, 'Missing signed raw event');
    const event = await stripe.webhooks.constructEventAsync(
      rawBody, signature, env.LG_STRIPE_TEST_WEBHOOK_SECRET,
    );
    if (!PAID_EVENTS.has(event.type)) return {state: 'ignored'};
    requireThat(event.livemode === false && EVENT.test(event.id ?? ''), 'Unexpected event scope');
    const object = event.data?.object;
    if (object?.metadata?.checkout_contract !== 'lg-merch-qa-v1') return {state: 'ignored'};
    requireThat(SESSION.test(object.id ?? '') && ID.test(object.metadata.order_id ?? ''),
      'Invalid event checkout reference');
    const order = await orders.getOrder(object.metadata.order_id);
    requireThat(order?.sessionId === object.id, 'Unknown or unbound checkout');
    // Re-read Stripe's current state; do not trust client callbacks or the event snapshot for fulfillment.
    const session = await stripe.checkout.sessions.retrieve(object.id);
    assertBinding(session, order);
    if (session.status !== 'complete' || session.payment_status !== 'paid') return {state: 'unpaid'};
    requireThat(PAYMENT.test(session.payment_intent ?? '')
      && session.collected_information?.shipping_details?.address?.country === order.country,
      'Missing verified payment or shipping scope');
    // Adapter must compare the bound order/session and enforce unique event and payment IDs
    // in the same transaction as the state transition. Do not add fulfillment side effects here.
    const advanced = await orders.recordPaymentOnce({
      eventId: event.id, sessionId: session.id, orderId: order.id, paymentId: session.payment_intent,
    });
    return {state: advanced ? 'sandbox_payment_verified' : 'duplicate'};
  }

  return Object.freeze({create, readStatus, acceptWebhook, origin: ORIGIN});
}
