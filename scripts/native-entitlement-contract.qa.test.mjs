// QA only: synthetic contract for a future authenticated native receipt verifier.
// Deliberately unmounted: does not belong in dist/, native builds, or a production route.
// Apple reference: https://developer.apple.com/documentation/storekit
// Google reference: https://developer.android.com/google/play/billing/security
import test from 'node:test';
import assert from 'node:assert/strict';

const sandboxProducts = Object.freeze({
  ios: { provider: 'storekit', product: 'qa.guild.ios', app: 'com.litgnosis.lityfied' },
  android: { provider: 'play-billing', product: 'qa.guild.android', app: 'com.litgnosis.lityfied' }
});

// `verifiedEvidence` stands for server-owned output from a platform verifier.
// Never pass an HTTP request body, decrypted client payload, or mere purchase result as evidence.
// Account binding, provider API integrity, deduplication and freshness must be verified upstream.
function evaluateSandboxEntitlement({ flag = false, stage, platform, accountId, now, verifiedEvidence }) {
  if (flag !== true || stage !== 'isolated-sandbox') return 'disabled';
  if (platform !== 'ios' && platform !== 'android') return 'denied';
  const expected = sandboxProducts[platform];
  const e = verifiedEvidence;
  if (!e || e.provider !== expected.provider || e.productId !== expected.product ||
    e.appId !== expected.app || e.environment !== 'sandbox' ||
    typeof accountId !== 'string' || !accountId || e.accountId !== accountId ||
    typeof e.transactionId !== 'string' || !e.transactionId.trim() ||
    !Number.isSafeInteger(now) || now < 0) return 'denied';
  if (e.status === 'revoked' || e.status === 'refunded') return 'revoked';
  if (e.status !== 'active' || !Number.isSafeInteger(e.expiresAt) || e.expiresAt <= now) return 'denied';
  return 'active';
}

const accountId = 'synthetic-a';
const fixture = (platform = 'ios') => ({
  flag: true, stage: 'isolated-sandbox', platform, accountId, now: 1000,
  verifiedEvidence: {
    provider: sandboxProducts[platform].provider, productId: sandboxProducts[platform].product,
    appId: sandboxProducts[platform].app, environment: 'sandbox', accountId,
    transactionId: 'synthetic-txn', status: 'active', expiresAt: 2000
  }
});
const withEvidence = (platform, changes) => {
  const f = fixture(platform);
  return { ...f, verifiedEvidence: { ...f.verifiedEvidence, ...changes } };
};

test('all production and default paths stay disabled', () => {
  assert.equal(evaluateSandboxEntitlement({ ...fixture(), stage: 'production' }), 'disabled');
  assert.equal(evaluateSandboxEntitlement({ ...fixture(), flag: false }), 'disabled');
  assert.equal(evaluateSandboxEntitlement({ ...fixture(), flag: 'true' }), 'disabled');
});
test('each sandbox platform accepts only its own matching evidence', () => {
  assert.equal(evaluateSandboxEntitlement(fixture('ios')), 'active');
  assert.equal(evaluateSandboxEntitlement(fixture('android')), 'active');
  assert.equal(evaluateSandboxEntitlement({ ...fixture('ios'), platform: 'android' }), 'denied');
  assert.equal(evaluateSandboxEntitlement({ ...fixture('android'), platform: 'ios' }), 'denied');
  assert.equal(evaluateSandboxEntitlement({ ...fixture('ios'), platform: 'web' }), 'denied');
});
test('unbound, missing, or wrongly scoped evidence fails closed', () => {
  for (const platform of ['ios', 'android']) {
    for (const changes of [
      { accountId: 'synthetic-b' }, { transactionId: '' }, { environment: 'production' },
      { productId: 'wrong-product' }, { appId: 'wrong-app' }, { provider: 'stripe' }
    ]) assert.equal(evaluateSandboxEntitlement(withEvidence(platform, changes)), 'denied');
    assert.equal(evaluateSandboxEntitlement({ ...fixture(platform), verifiedEvidence: null }), 'denied');
  }
});
test('pending, unknown, expired and malformed evidence cannot grant access', () => {
  for (const changes of [
    { status: 'pending' }, { status: 'unknown' }, { expiresAt: 1000 },
    { expiresAt: 999 }, { expiresAt: null }, { expiresAt: Infinity }
  ]) assert.equal(evaluateSandboxEntitlement(withEvidence('ios', changes)), 'denied');
});
test('refund and revocation remove access immediately across both platforms', () => {
  for (const platform of ['ios', 'android']) for (const status of ['revoked', 'refunded']) {
    assert.equal(evaluateSandboxEntitlement(withEvidence(platform, { status })), 'revoked');
  }
});


// Model the deadline with a verified schedule supplied by the QA fixture, not a clock
// derived from a notification-creation time. Pending purchases do not start the window.
// Production integration requires acknowledging verified PURCHASED purchases after granting.
// Licensed test scenarios may accelerate the deadline; do not reuse the production window.
function googleAcknowledgement({ purchaseState, acknowledged, purchasedAt, allowedWindowMs, observedAt }) {
  if (purchaseState !== 'purchased') return 'not-applicable';
  if (![purchasedAt, allowedWindowMs, observedAt].every(Number.isSafeInteger) ||
      purchasedAt < 0 || allowedWindowMs <= 0 || observedAt < purchasedAt) return 'unknown';
  if (acknowledged === true) return 'acknowledged';
  if (acknowledged !== false) return 'unknown';
  return observedAt - purchasedAt >= allowedWindowMs ? 'reconcile-with-google' : 'acknowledge';
}

// In-memory proof only: use a durable unique-key transaction in any actual backend.
// sequence represents monotonically ordered verified provider observations after
// reconciliation, not a caller's timestamp or an assumption of notification delivery order.
function createSandboxLedger() {
  const seen = new Map();
  const records = new Map();
  return {
    apply(input, eventId, sequence) {
      const disposition = evaluateSandboxEntitlement(input);
      if (disposition !== 'active' && disposition !== 'revoked') return disposition;
      if (typeof eventId !== 'string' || !eventId.trim() || !Number.isSafeInteger(sequence) ||
          sequence < 1) return 'denied';
      const { platform, accountId, verifiedEvidence: e } = input;
      const key = JSON.stringify([platform, e.appId, e.productId, e.transactionId]);
      const eventKey = JSON.stringify([platform, e.appId, eventId]);
      const fingerprint = JSON.stringify([key, accountId, disposition, e.expiresAt ?? null, sequence]);
      if (seen.has(eventKey)) return seen.get(eventKey) === fingerprint ? 'duplicate' : 'conflict';
      const existing = records.get(key);
      if (existing && existing.accountId !== accountId) return 'denied';
      if (existing && sequence <= existing.sequence) return 'stale';
      // A renewal/repurchase after a terminal reversal needs separate upstream proof.
      if (existing?.disposition === 'revoked' && disposition === 'active') return 'denied';
      records.set(key, { accountId, platform, disposition, expiresAt: e.expiresAt, sequence });
      seen.set(eventKey, fingerprint);
      return 'applied';
    },
    restore({ stage, flag, platform, accountId, now }) {
      if (flag !== true || stage !== 'isolated-sandbox' || !Number.isSafeInteger(now) || now < 0) return 'disabled';
      return Array.from(records.values()).some(value =>
        value.accountId === accountId && value.platform === platform &&
        value.disposition === 'active' && value.expiresAt > now
      ) ? 'active' : 'denied';
    }
  };
}

test('Google acknowledgement uses purchased time and the scenario-specific deadline', () => {
  const purchasedAt = 5000;
  for (const allowedWindowMs of [3 * 24 * 60 * 60 * 1000, 3 * 60 * 1000]) {
    const a = { purchaseState: 'purchased', acknowledged: false, purchasedAt, allowedWindowMs };
    assert.equal(googleAcknowledgement({ ...a, purchaseState: 'pending', observedAt: purchasedAt }), 'not-applicable');
    assert.equal(googleAcknowledgement({ ...a, observedAt: purchasedAt + allowedWindowMs - 1 }), 'acknowledge');
    assert.equal(googleAcknowledgement({ ...a, observedAt: purchasedAt + allowedWindowMs }), 'reconcile-with-google');
    assert.equal(googleAcknowledgement({ ...a, acknowledged: true, observedAt: purchasedAt + allowedWindowMs }), 'acknowledged');
    assert.equal(googleAcknowledgement({ ...a, observedAt: purchasedAt - 1 }), 'unknown');
  }
});

test('sandbox ledger independently rejects production evidence and never restores to production', () => {
  for (const platform of ['ios', 'android']) {
    const ledger = createSandboxLedger();
    assert.equal(ledger.apply(withEvidence(platform, { environment: 'production' }), 'same-id', 1), 'denied');
    assert.equal(ledger.apply(fixture(platform), 'same-id', 1), 'applied');
    assert.equal(ledger.restore({ ...fixture(platform), stage: 'production' }), 'disabled');
  }
});

test('duplicate, conflicting, and out-of-order events cannot reactivate a refund', () => {
  const ledger = createSandboxLedger(), active = fixture('android');
  assert.equal(ledger.apply(active, 'purchase', 1), 'applied');
  assert.equal(ledger.apply(active, 'purchase', 1), 'duplicate');
  assert.equal(ledger.apply(withEvidence('android', { expiresAt: 3000 }), 'purchase', 1), 'conflict');
  assert.equal(ledger.apply(withEvidence('android', { status: 'refunded' }), 'refund', 3), 'applied');
  assert.equal(ledger.apply(active, 'late', 2), 'stale');
  assert.equal(ledger.apply(active, 'new', 4), 'denied');
  assert.equal(ledger.restore(active), 'denied');
});

test('same account restores across devices, other accounts cannot adopt a transaction', () => {
  for (const platform of ['ios', 'android']) {
    const ledger = createSandboxLedger(), a = fixture(platform);
    assert.equal(ledger.apply({ ...a, deviceId: 'device-one' }, 'purchase', 1), 'applied');
    assert.equal(ledger.restore({ ...a, deviceId: 'device-two' }), 'active');
    const b = { ...a, accountId: 'synthetic-b', verifiedEvidence: { ...a.verifiedEvidence, accountId: 'synthetic-b' } };
    assert.equal(ledger.apply(b, 'foreign-restore', 2), 'denied');
    assert.equal(ledger.restore(b), 'denied');
    assert.equal(ledger.restore({ ...a, platform: platform === 'ios' ? 'android' : 'ios' }), 'denied');
    assert.equal(ledger.restore({ ...a, now: a.verifiedEvidence.expiresAt }), 'denied');
  }
});
