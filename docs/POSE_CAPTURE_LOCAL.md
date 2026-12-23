# Local pose capture beta
Build runtime before Next build with node scripts/install-pose-runtime.mjs. It downloads the official immutable npm package into a temporary cache and validates SHA512 before extracting only three needed assets. Do not commit binaries. The user downloads the 5,777,746-byte official model separately and selects it locally. File size and exact SHA-256 checked before camera or runtime can start. No model from network automatically; no external requests on capture. SIMD-capable browsers only; fail closed elsewhere. Runtime ~11MB, lazy only after consent/start.

Scope ONLY /pose-capture/index.html (adult standalone; no index). Header insertion in next.config.ts; do not modify existing routes:
- Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'
- Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=()
- Referrer-Policy: no-referrer
- X-Robots-Tag: noindex, nofollow
- Cache-Control: no-store

This is local CPU body tracking, not AI animation retargeting, professional depth capture, or facial motion capture. Export 22 body points with normalized coordinates; raw video never retained; 30s hard stop. Explicit adult confirmation, no camera or mic until start, camera stopped on stop/clear/consent withdrawal/hidden page/navigation. Motion JSON retains sensitive body coordinates in memory until clear/page exit.

QA virtual camera generated from existing public first-party press photo, never distributed. Command CHROMIUM_PATH=/path/to/chromium POSE_MODEL_TASK=/path/to/official/model.task POSE_FAKE_CAMERA_Y4M=/path/to/test.y4m python scripts/pose-capture-browser-smoke.py.
