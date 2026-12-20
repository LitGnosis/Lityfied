# Crystal Awakening

Original single-player match-three puzzle, 30 deterministic stages. The static files have no third-party dependencies, login, tracking, store links or paid mechanics. The browser holds only a completed-gate list under its own game key; storage refusals leave the game playable. Sound effects and ambient music are independent opt-ins, synthesized locally. Full screen is offered when the browser supports it. It is not linked from family pages.

- Play at `/games/crystal-awakening/index.html` by serving the Studio `public` tree. Tap or swipe; use keyboard arrows and Enter/Space, or Shift + arrow for direct swaps.
- Challenge is the 30-gate campaign. Relaxed has unlimited moves and opens every gate for practice without changing the campaign save. Daily gate cycles through the verified campaign at midnight UTC. Pause blocks game input. Scene progression teaches crystal colors and cascades, shadow seals, then prism activation. A deterministic test constructs a winning witness for each exact seed within the shown move budget.
- Verify with `node --test tests/crystal-awakening.test.mjs` and a local static server. No deployment is triggered by those commands.
