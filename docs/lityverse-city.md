# Lityverse: City of Illumination

Entry: `/games/lityverse-city/index.html`. This is a self-contained solo 3D adventure. It does not have multiplayer, chat, virtual transactions, user accounts, persistent progress, an editor, or a connection to Glowville. Reloading starts over. Returning to the plaza preserves the current mission.

## Mission
Gather five Light Shards hidden around the city. Earn three guild seals through the Echo Chamber's patterns, Pulse Foundry's timing, and Mirror Archive's switch puzzle. Land on all five rooftop platforms in sequence. Then interact with the Lantern Gate to restore it; free exploration and a fresh mission remain available.

- Desktop: WASD / arrows, Q and R or drag to turn, Space to jump, E to use. The canvas can be focused from the keyboard; the modal and game buttons use native controls.
- Mobile: left joystick, drag the canvas to look, and tap Jump / Use. Compass and grid show orientation and distance.
- Optional original audio is off by default. Turn it on for a synthesized city theme and trial effects.

The city is rendered as actual perspective-projected triangle geometry with a depth buffer. Buildings obstruct movement; elevated platforms are traversable only when the avatar reaches them. The camera pulls in around obstructions. The game uses no external libraries, requests, user data, or storage, and requires WebGL. A readable fallback explains the requirement; there is no fake 2D city. `node tests/city-world.test.mjs` checks deterministic physics rules and mission gates; development QA also uses headless Chromium and real keyboard/touch input.
