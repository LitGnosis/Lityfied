#!/usr/bin/env node
// Read-only public HTTP smoke checks. No credentials, mutations or dependencies.
// Run with Node 18+: node scripts/public-media-smoke.mjs
// Optional: LITYFIED_BASE_URL=https://approved-preview.example node scripts/public-media-smoke.mjs
const base = new URL(process.env.LITYFIED_BASE_URL || 'https://lityfied.com');
if (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost','127.0.0.1'].includes(base.hostname))) {
  throw new Error('Use HTTPS (or local HTTP for development).');
}
const checks = [
  ['/', /Illumination Continuum/i],
  ['/universe/tv.html', /screening|watch|documentary/i],
  ['/metaverse.html', /Illumination Continuum/i],
  ['/universe/tales.html', /Tales From the Unprogrammed/i],
  ['/academy.html', /Academy/i],
  ['/escape-the-construct.html', /Escape the Construct/i],
  ['/creator-lab/landing.html', /Lityfied/i],
  ['/research/index.html', /Institute|Unexamined Conditioning/i],
  ['/press.html', /Press/i],
];
async function check([path, expected]) {
  const url = new URL(path, base);
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { redirect: 'follow', signal: controller.signal,
      headers: { accept: 'text/html', 'user-agent': 'Lityfied-Public-Smoke/1.0' } });
    const final = new URL(response.url);
    if (final.origin !== base.origin) throw new Error('Unexpected cross-origin redirect');
    if (final.pathname !== url.pathname && final.pathname.replace(/\/$/, '') !== url.pathname.replace(/\/$/, '')) {
      throw new Error('Unexpected redirect to ' + final.pathname);
    }
    if (!response.ok) throw new Error('HTTP ' + response.status);
    if (!/text\/html/i.test(response.headers.get('content-type') || '')) throw new Error('Expected HTML');
    const body = await response.text();
    if (!expected.test(body)) throw new Error('Expected page marker absent');
    if (!/<title(?:\s[^>]*)?>\s*[^<]+<\/title>/i.test(body)) throw new Error('Page title missing');
    return { path, status: response.status, pass: true, elapsedMs: Date.now() - start };
  } catch (error) {
    return { path, pass: false, error: String(error.message || error), elapsedMs: Date.now() - start };
  } finally { clearTimeout(timer); }
}
const results = [];
// Sequential to avoid creating unnecessary production load.
for (const item of checks) results.push(await check(item));
console.log(JSON.stringify({ checkedAt: new Date().toISOString(), origin: base.origin, checks: results,
  scope: 'HTTP/content smoke only; not browser rendering, media playback, accessibility or commerce verification' }, null, 2));
if (results.some(result => !result.pass)) process.exitCode = 1;
