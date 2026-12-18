import test from 'node:test';
import assert from 'node:assert/strict';
import {handleSignup, VERSION} from '../app/api/intentional-resources/policy';
const origin = 'https://lityfied.com';
const accepted = {email: 'Reader@Example.test ', consent: true, version: VERSION};
const req = (value: unknown, overrides: Record<string, string> = {}) => new Request(origin + '/api/intentional-resources', {
  method: 'POST', headers: {origin, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...overrides},
  body: JSON.stringify(value)
});
const fail = async (): Promise<'received'> => { assert.fail('must not write'); };
test('normalizes email and keeps the consent version; does not echo address', async () => {
  const response = await handleSignup(req(accepted), origin, async (email, version) => {
    assert.equal(email, 'reader@example.test');
    assert.equal(version, VERSION);
    return 'received';
  });
  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), {status: 'received'});
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
test('rejects missing opt-in, stale consent, invalid address, extra data and oversized body', async () => {
  for (const value of [
    {...accepted, consent: false}, {...accepted, version: 'old'}, {...accepted, email: 'x..y@example.test'},
    {...accepted, email: 'x@y'}, {...accepted, dateOfBirth: 'do not collect'}, {...accepted, email: 'a'.repeat(3000)}
  ]) assert.equal((await handleSignup(req(value), origin, fail)).status, 400);
});
test('rejects foreign origin and non-JSON', async () => {
  assert.equal((await handleSignup(req(accepted, {origin: 'https://example.test'}), origin, fail)).status, 403);
  assert.equal((await handleSignup(req(accepted, {'sec-fetch-site': 'cross-site'}), origin, fail)).status, 403);
  assert.equal((await handleSignup(req(accepted, {'content-type': 'text/plain'}), origin, fail)).status, 415);
});
test('returns same confirmation for repeated email, stays closed on storage errors, handles intake cap', async () => {
  assert.deepEqual(await (await handleSignup(req(accepted), origin, async () => 'duplicate')).json(), {status: 'received'});
  assert.equal((await handleSignup(req(accepted), origin, async () => { throw new Error('hidden'); })).status, 503);
  assert.equal((await handleSignup(req(accepted), origin, async () => 'full')).status, 429);
});
