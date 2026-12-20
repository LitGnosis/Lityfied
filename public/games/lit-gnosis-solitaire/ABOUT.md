# Lit Gnosis Solitaire
A standalone Lityfied game served by `/games/lit-gnosis-solitaire/`.
For hosting with plain static-file support use `/games/lit-gnosis-solitaire/index.html`.
No account, backend, tracking, advertisements, prizes or payment.

The Lit Gnosis Illusion Breaker 54-card Collector Deck is the approved source for the 52 standard fronts and deck back. The two jokers are excluded by Klondike rules. The first eight cards of the approved 60-card Sovereignty Oracle deck supply Oracle Memory; its deck back is used while cards are hidden. Browser assets are reduced-size WebP renditions of original card art, not new or temporary art. The official candle seal appears in the navigation. Do not distribute the source print PDFs through this page.

All 64 deterministic draw-one deals have exact winning witnesses exercised by `node scripts/solitaire-smoke.mjs`. Playing different moves can still require undo or restart. Relaxed and timed modes use the same rules. Sound is original synthesized melody, off by default. Progress is written to this device only on explicit Save to device; there is no cloud sync. The saved game retains up to the last 100 undo states. No family pages or shared routes changed.

Repeat browser coverage against a local production server with `python scripts/solitaire-browser-smoke.py` (requires Python Playwright and Chromium). Override `SOLITAIRE_TEST_URL` for another loopback build and `SOLITAIRE_CHROMIUM` for an installed executable. The test uses an accelerated browser clock and an emulated phone touch device, not a physical phone.

Source validation fingerprints (SHA-256, source PDFs not served):
- Illusion Breaker 54-card collector deck: 43d62b534d7d0fbc5eab24e01a1008ecb6cecf5ad7fe3420c36a4c72cdb1e246
- Sovereignty Oracle 60-card reflection deck: 6c0be4b199093e48389820831c07280def473dcaf9f7aafdc94d93a682b907a6

Choose Full screen for the browser's native mode where available. The same control falls back to a compact view on unsupported devices; use Exit full screen or Escape to return. To verify seven portrait/tablet/desktop widths and two phone landscape widths, run `python scripts/solitaire-layout-smoke.py` against the local production server (default port 4195; override `SOLITAIRE_TEST_ORIGIN` and, if needed, `SOLITAIRE_CHROMIUM`).
