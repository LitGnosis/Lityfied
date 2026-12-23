# Local offer recorder (staged)
Copy public/record-offer into integration public/record-offer. Add exactly this route-specific header rule after any general security header rules in the existing Next config; do not widen microphone permission anywhere else:

```ts
{ source: '/record-offer/index.html', headers: [
  { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; media-src blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' },
  { key: 'Cache-Control', value: 'no-store' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Content-Type-Options', value: 'nosniff' }
] },
```

Verify real Next/proxy can supply these exact headers without duplicate restrictive microphone policies; default elsewhere must still be microphone=(). Do not link from child sections. Existing audio tool reachable via /ai-studio?tool=audio. User manually downloads and imports audio; no handoff via storage/network. Browser timer limits capture under normal foreground playback; page visibility change stops early, pagehide discards immediately. OS/browser may shut down capture earlier; no claim of precise sub-frame timeout. No cloud calls/automatic transcription. Test fixtures use synthetic tone audio (not speech).

```sh
CHROMIUM_PATH=/usr/bin/chromium python tests/mic-smoke.py
```
