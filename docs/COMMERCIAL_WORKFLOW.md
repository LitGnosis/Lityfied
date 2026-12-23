# Local 30-second commercial storyboard builder
Copy the three JS/CSS files and the HTML into public/creator-lab. Link to /creator-lab/commercial-workflow.html from the adult Creator Lab and commercial pages only. The HTML includes a no-network restrictive CSP. Also add a specific Next header before general adult policies:
```
{ source: '/creator-lab/commercial-workflow.html', headers: [
 { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
 { key: 'Cache-Control', value: 'no-store' }, { key: 'Referrer-Policy', value: 'no-referrer' }
] },
```
No automatic requests or browser storage; users initiate downloads explicitly. The TXT has visual directions, roles and exact timing plus user copy; importable animation JSON contains only text, media-free scene metadata, style and timing. The animation editor handles actual rights-cleared asset import and local capture. No automatic translation, artificial intelligence, watermark removal, cloud execution or promised ad performance.
