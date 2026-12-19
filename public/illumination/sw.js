/* Public adult-only offline application. Do not broaden its scope or cache allowlist. */
'use strict';
const prefix = 'illumination-shell-';
const cacheName = prefix + 'v3';
const app = '/illumination/';
const lityfied = ['lityfied.com', 'www.lityfied.com'].includes(self.location.hostname);
const core = ['index.html','quiz.js','quiz.css','quiz-config.js','passport-adapter.js','install.js','tracker.html','tracker.js','tracker.css','manifest.webmanifest'].map(p => app + p);
const icons = ['app-icon-192.png','app-icon-512.png'].map(p => app + p);
const passport = '/universe/scouter-progress.js';
const pinned = new Set([...core, ...icons, ...(lityfied ? [passport] : [])]);

function permitted(url) {
  if (url.origin !== self.location.origin) return false;
  if (!pinned.has(url.pathname)) return false;
  if (url.pathname === app + 'index.html' && url.search === '?source=pwa') return true;
  return !url.search;
}
function publicRequest(path) {
  return new Request(new URL(path, self.location.origin), {credentials:'omit', cache:'reload', redirect:'error'});
}
async function fetchPublic(path) {
  const res = await fetch(publicRequest(path));
  if (!res.ok || res.redirected || res.type === 'opaque') throw new Error('Unavailable public asset: ' + path);
  const type = res.headers.get('content-type') || '';
  if ((path.endsWith('.html') && !type.includes('text/html')) ||
      (path.endsWith('.js') && !/(javascript|ecmascript)/i.test(type)) ||
      (path.endsWith('.css') && !type.includes('text/css')) ||
      (path.endsWith('.png') && !type.includes('image/png'))) throw new Error('Unexpected asset type: ' + path);
  return res;
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const all = [...pinned].map(async p => [p, await fetchPublic(p)]);
    const ready = await Promise.all(all);
    const cache = await caches.open(cacheName);
    await Promise.all(ready.map(([p, r]) => cache.put(p, r)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (!permitted(url)) return;
  // For navigations Safari may use an empty client id. Only exact scoped, public HTML
  // is a navigation response; never answer a document request to the Passport asset.
  if (e.request.mode === 'navigate' && (!url.pathname.startsWith(app) || !url.pathname.endsWith('.html'))) return;
  if (url.pathname === passport && !e.clientId) return;
  e.respondWith((async () => {
    if (url.pathname === passport) {
      const client = await self.clients.get(e.clientId);
      if (!client || !new URL(client.url).pathname.startsWith(app)) return fetch(e.request);
    }
    const cache = await caches.open(cacheName);
    // A verified, atomic release snapshot prevents mixing old and new scripts.
    // Advance the cache version as part of each application asset update.
    const saved = await cache.match(url.pathname);
    if (saved) return saved;
    return fetchPublic(url.pathname);
  })());
});

