# Professional local graphics composer
Copy the four public/creator-lab files into the existing adult Creator Lab. Add link to /creator-lab/graphics-workflow.html from artwork/creative pages only. The page uses its own strict no-connect CSP meta; add route header:
```
{ source: '/creator-lab/graphics-workflow.html', headers: [
 { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'none'; worker-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
 { key: 'Cache-Control', value: 'no-store' }, { key: 'Referrer-Policy', value: 'no-referrer' }
] },
```
No auto network, browser storage, outside assets, watermark removal, model inference, authentication or automatic publishing. Native Canvas layouts with editable text and user-supplied images; imported photos may be enlarged, not enhanced. Standard export 1920×1080, 1080×1920, 1080×1080 or 1440×2160. Desktop extra-large composition uses 4/3 native dimensions; touch-first/small or low-memory devices fall back explicitly. All output should be visually reviewed; no professional approval is inferred.
