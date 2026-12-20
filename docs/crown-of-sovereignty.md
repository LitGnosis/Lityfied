# Crown of Sovereignty

Entry: `/games/crown-of-sovereignty/index.html`.

Crown is an original solo tactical arena with ten free cards, three editable six-card starters and no online accounts, spending, or network opponents. Decks saved by the player remain in that browser only. A duel never needs a server after its first-party files have loaded, but offline installation or reload is not offered.

Commands: select a card on screen or 1–6, then deploy or cast in West/Center/East (A/S/D). Hold or Advance orders change that lane's units (Shift+A/S/D). Positioning, targeting, resource pressure, scoring, cooldowns and CPU actions share the exact same dependency-free rules engine. Both core turrets use the same mechanic.

The Lantern, Mirror and Storm Gates relocate every 24 seconds. Controlled gates alter regeneration, damage resistance/tactic cost, or speed and attack damage. A contested gate cannot be captured. The match ends on core defeat or at 3:42, when core integrity then captured gates decide the winner. Rapid defeats are possible if a player leaves a lane undefended; matches cannot auto-win for a passive player.

Original Canvas hero and arena geometry, original SVG cover, and an original synthesized four-bar arrangement with an optional mute. No likenesses, external assets, or soundtrack files.

`node --test tests/crown-engine.test.mjs` exercises decks, deployment constraints, orders, tactical effects, resources, all gateways and authentic win/loss.
