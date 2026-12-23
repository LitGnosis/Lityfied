import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const portal = source('public/studio-licensing/index.html');

test('reviewed portal is discoverable through both existing public entry points', () => {
  for (const path of ['public/universe/press.html', 'public/universe/licensing.html']) {
    assert.match(source(path), /<a href="\/studio-licensing">Studio &amp; Licensing portal<\/a>/);
  }
  assert.match(source('public/sitemap.xml'), /https:\/\/lityfied\.com\/studio-licensing/);
  assert.match(source('next.config.ts'), /source: '\/studio-licensing', destination: '\/studio-licensing\/index\.html'/);
  assert.match(source('proxy.ts'), /"\/studio-licensing",/);
});

test('email-only discussion never renders input, executable JavaScript, or an API', () => {
  assert.match(portal, /Online intake is off/);
  assert.match(portal, /mailto:hello@litgnosis\.com\?subject=Lityfied%20Studio%20%26%20Licensing%20Inquiry&amp;cc=litgnosisllc%40gmail\.com"/);
  assert.doesNotMatch(portal, /<(form|input|script|textarea|iframe|select|button)\b|\/api\/|mailto:[^"]*body=/i);
  assert.match(source('next.config.ts'), /form-action 'none'/);
  assert.equal(existsSync(new URL('../app/api/studio-licensing/route.ts', import.meta.url)), false);
});

test('the published file would be the exact Phase 4 press deck', () => {
  const pdf = readFileSync(new URL('../public/studio-licensing/lityfied-press-licensing-deck.pdf', import.meta.url));
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.equal(createHash('sha256').update(pdf).digest('hex'), 'beafe463b0a64758e16f1b63dc18e782f9fb12c15f0218f1dcfc99d6e772622c');
});
