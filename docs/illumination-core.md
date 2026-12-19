# Illumination Core
New adult arcade entry: `/universe/illumination-core.html`. It does not load camera, microphone, network trackers, a CDN, or paid services. At runtime a vendored Three.js module renders the mesh/rings with MeshToonMaterial, a nearest-filter palette and geometric outlines. The two-dimensional relay is functional even when the module is unavailable, WebGL initialization fails, or context is lost.

Controls: buttons, focused-viewport arrow keys, drag, and mobile touch. Reduced motion replaces the animated surge with a lit visual state. Activating the surge calls the existing local Scouter event `core:first-surge`, whose fixed ID deduplicates progress on this device. No identity or paid entitlements. Family pages must not load this module or the Scouter; preserve the Arcade's separate family play links.

Vendor: Three.js 0.170.0, unmodified `package/build/three.module.min.js` and `package/LICENSE` extracted from https://registry.npmjs.org/three/-/three-0.170.0.tgz . MIT license accompanies vendor. Use local/static copies, not a CDN. SHA-512 tarball base64: `FQK+LEpYc0fBD+J8g6oSEyyNzjp+Q7Ks1C568WWaoMRLW+TkNNWmenWeGgJjV105Gd+p/2ql1ZcjYvNiPZBhuQ==`.

Browser QA: run `scripts/qa-illumination-core.py` with BASE_URL pointing at the merged local build, Python Playwright, and CHROMIUM_BINARY as required. The harness forces SwiftShader for local software WebGL tests and deliberately blocks the vendor file in its separate mobile touch/reduced-motion test. No actual user device or hardware GPU was required to run these tests.
