import assert from 'node:assert/strict';
import test from 'node:test';
import {createSandboxCheckout} from './contract.mjs';

const ENV = {NODE_ENV:'test', LG_EMBEDDED_CHECKOUT:'sandbox',
  LG_STRIPE_TEST_SECRET:'sk_test_fixture', LG_STRIPE_TEST_WEBHOOK_SECRET:'whsec_fixture'};
const INPUT = {owner:'owner-one', requestId:'request-one', sku:'WRAPPED-BOOK-QA', quantity:2, country:'US'};
const RAW = {rawBody:Buffer.from('fixture'), signature:'valid'};
function fixture() {
  const rows = new Map(), payments = new Set(), events = new Set();
  let session, parameters, key, calls = 0;
  const orders = {
    reserve: async (value) => {
      const previous = [...rows.values()].find(row => row.owner === value.owner && row.requestId === value.requestId);
      if (previous) return {...previous};
      rows.set(value.id,{...value});
      return {...value};
    },
    bindSession: async ({id,owner,sessionId}) => {
      const order = rows.get(id);
      assert.equal(order.owner,owner);
      assert.ok(!order.sessionId || order.sessionId === sessionId);
      order.sessionId = sessionId;
    },
    getOrder: async id => rows.get(id),
    recordPaymentOnce: async ({eventId,sessionId,orderId,paymentId}) => {
      const order = rows.get(orderId);
      assert.equal(order.sessionId,sessionId);
      if (events.has(eventId) || payments.has(paymentId) || order.paymentId) return false;
      events.add(eventId);
      payments.add(paymentId);
      order.paymentId = paymentId;
      return true;
    },
  };
  const stripe = {
    checkout: {sessions:{
      create: async (params, options) => {
        calls++;
        if (session) {
          assert.deepEqual(params, parameters);
          assert.equal(options.idempotencyKey,key);
          return {...session};
        }
        parameters = params;
        key = options.idempotencyKey;
        session = {
          livemode:false,id:'cs_test_fixture',
          client_secret:'cs_test_fixture_secret_fixture',
          ui_mode:params.ui_mode,mode:params.mode,client_reference_id:params.client_reference_id,
          metadata:params.metadata,currency:'usd',amount_subtotal:2000,amount_total:2500,
          total_details:{amount_shipping:500},status:'open',payment_status:'unpaid',
        };
        return {...session};
      },
      retrieve: async (id) => {
        assert.equal(id,session.id);
        return {...session};
      },
    }},
    webhooks:{constructEventAsync:async (raw,signature,secret) => {
      assert.equal(secret, ENV.LG_STRIPE_TEST_WEBHOOK_SECRET);
      assert.equal(raw.toString(),'fixture');
      assert.equal(signature,'valid');
      return {id:'evt_fixture',livemode:false,type:'checkout.session.completed',data:{object:{...session}}};
    }},
  };
  const checkout = createSandboxCheckout({env:ENV,makeStripeClient:() => stripe,orders});
  return {checkout, params:()=>parameters, calls:()=>calls,
    patch: change=>Object.assign(session,change),
    paid: () => Object.assign(session,{status:'complete',payment_status:'paid',payment_intent:'pi_fixture',
      collected_information:{shipping_details:{address:{country:'US'}}}})};
}

test('production, missing opt-in and live key fail before any Stripe client exists', () => {
  for (const config of [{NODE_ENV:'production'},{LG_EMBEDDED_CHECKOUT:'off'},{LG_STRIPE_TEST_SECRET:'sk_live_fixture'}]) {
    assert.throws(() => createSandboxCheckout({env:{...ENV,...config},makeStripeClient:()=>assert.fail()}),/disabled/);
  }
});

test('server catalog rejects a bad SKU, quantity and geography, and ignores price injection', async () => {
  const f = fixture();
  for (const change of [{sku:'unknown'},{quantity:0},{quantity:6},{quantity:2.5},{country:'CA'}])
    await assert.rejects(f.checkout.create({...INPUT,...change}),/Unsupported/);
  assert.equal(f.calls(),0);
  await f.checkout.create({...INPUT,amount_total:1, unit_amount:1});
  assert.equal(f.params().line_items[0].price_data.unit_amount,1000);
  assert.equal(f.params().shipping_options[0].shipping_rate_data.fixed_amount.amount,500);
  assert.equal(f.params().ui_mode,'embedded_page');
  assert.equal(f.params().redirect_on_completion,'never');
  assert.ok(!('payment_method_types' in f.params()) && !('success_url' in f.params()));
});

test('rechecks ownership, freezes intent and uses provider idempotency even with concurrent calls', async () => {
  const f = fixture();
  const [result,retry] = await Promise.all([f.checkout.create(INPUT),f.checkout.create(INPUT)]);
  assert.deepEqual(retry,result);
  await assert.rejects(f.checkout.create({...INPUT,quantity:3}),/Immutable intent/);
  await assert.rejects(f.checkout.readStatus({orderId:result.orderId,owner:'owner-two'}),/not found/);
  assert.equal((await f.checkout.readStatus({orderId:result.orderId,owner:INPUT.owner})).state,'awaiting_verified_payment');
});

test('signature rejection, unpaid status, amount and destination checks do not advance payment', async () => {
  const f = fixture();
  const result = await f.checkout.create(INPUT);
  await assert.rejects(f.checkout.acceptWebhook({...RAW,signature:'wrong'}));
  assert.equal((await f.checkout.acceptWebhook(RAW)).state,'unpaid');
  f.paid();
  f.patch({amount_total:1});
  await assert.rejects(f.checkout.acceptWebhook(RAW),/does not match/);
  f.patch({amount_total:2500,collected_information:{shipping_details:{address:{country:'CA'}}}});
  await assert.rejects(f.checkout.acceptWebhook(RAW),/shipping scope/);
  assert.equal((await f.checkout.readStatus({orderId:result.orderId,owner:INPUT.owner})).state,'awaiting_verified_payment');
});

test('confirmed sandbox payment advances once only, including racing callback retries', async () => {
  const f = fixture();
  const result = await f.checkout.create(INPUT);
  f.paid();
  const receipts=await Promise.all([f.checkout.acceptWebhook(RAW),f.checkout.acceptWebhook(RAW)]);
  assert.deepEqual(receipts.map(x=>x.state).sort(),['duplicate','sandbox_payment_verified']);
  assert.equal((await f.checkout.readStatus({orderId:result.orderId,owner:INPUT.owner})).state,'sandbox_payment_verified');
  await assert.rejects(f.checkout.create(INPUT),/already paid/);
});
