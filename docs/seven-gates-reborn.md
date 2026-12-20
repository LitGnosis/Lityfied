# Seven Gates: Reborn

An original Lityfied Studio platform action game. The current public Seven Gates of Discernment game on itch.io is unchanged. Reborn is standalone at `/games/seven-gates-reborn/index.html`; this branch does not add any arcade links or trigger deployment.

Seven distinct objective types: precise platforming, clue-order relays, warden arena, two-valve bridge, timing and sigil collection, upper lift vs lower route, and a three-phase boss. The player is Cipher-9. Seal, shard, movement, melee and boss behavior use deterministic 60 Hz simulation. Shards unlock three optional performance upgrades without paying or replay farming. The browser stores only game progress. No libraries, remote art, ads, tracking, family-route changes or external services.

Verify: `node --test tests/seven-gates-reborn.test.mjs`, then play through the direct HTML entry point. Use keyboard arrows/A/D and Space/W, F to strike, E to use, P to pause. Touch has separate held left/right and tap/hold action buttons. No runtime dependency on development tools.
