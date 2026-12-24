# Fog Drift and Sovereign Aura — local 3D render release

These are the existing original browser games on their unchanged URLs and original deterministic race/arena simulations. The standalone game pages now use actual WebGL2 geometry on supported browsers and a manual 2D compatibility toggle. No new online mode, physics engine, paid service, remote asset, ads, account or score-sharing policy is introduced. The existing solo and separate authorized private room stay distinct.

## Implementation and license

- Reused the repository's existing `public/universe/core/three.module.min.js`, Three.js revision 170 (MIT; existing `THREE-LICENSE.txt` retained). No new dependency or CDN. Rapier is not added: changing the deterministic core/collision physics would alter the original scores and replay contracts.
- `three-game-renderer.mjs` is original render-only geometry: Fog's perspective curved road, elevated rails, city, original wedge car, shards/barriers; Aura's orthographic 3D court, floor, neon rings, hovercraft, collectibles and labels. Rendered geometry positions derive directly from existing logical coordinates. No external models, images, songs or new SFX.
- Independent GL canvas copies actual frames onto the existing accessible Canvas2D gameplay surface, so game IDs, controls, original fallback visuals and capture/share links stay unchanged. WebGL loss and unsupported capability fall back without changing game state; manual mode toggling disposes/recreates geometry. Restart resets the original simulation, not the renderer. Pagehide cancels RAF/releases GL/audio context; ready/paused states avoid redundant frame draws.
- Existing strict CSP unchanged. The public opaque sandbox embed may lack CORS for the new module; its existing 2D experience remains functional. No unapproved frame or CORS expansion. Standalone current URLs remain `/arcade/play/fog-drift` and `/arcade/play/sovereign-aura`.
- Existing game-specific actual capture WebPs at `public/universe/assets/arcade-key-art/{fog-drift,sovereign-aura}-capture.webp` and matching `-play-preview.webp` replaced with authentic 3D gameplay recordings. Both animated previews contain 12 successive actual rendered frames, nominal 3 seconds, no generated/faked gameplay or audio. Old fallback is still available on unsupported devices.

## Local verification

`CHROMIUM=/tmp/chromium python tests/arcade-3d-browser.py`: actual WebGL2/SwiftShader browser geometry proof, desktop/mobile emulated viewports, original keyboard/touch boost/dodge and movement, pause, mode toggle, re-enable, direct restart/score/boost/aura reset assertions, no external network requests, actual WebGL loss recovery, unsupported WebGL fallback and existing opaque sandbox embed. Rendering proof before deployment: Fog 32 draw calls / 10,978 triangles and Aura 59 / 11,354 triangles on fixture frames; exact counts depend on visible objects. Samples use headless emulated browser, not a phone GPU benchmark; no advertised latency, guaranteed FPS, or high-end 3D claim. Actual restart click resets state, not a promised milliseconds threshold.

Node regression: existing arcade original release, cover catalog and Aura core tests; no game-core changes. No production deployment or new spending from this focused implementation.
