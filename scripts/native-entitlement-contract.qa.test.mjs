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
