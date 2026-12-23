# Private adult game evaluation SDK v1.0.0

This additive private export uses the existing evaluation package builder and includes Crystal Awakening, Illusion Breaker: Ascension (beta) and Seven Gates: Reborn. Only exported copies change, not public game code or production framing policy. The studio must approve the partner, territory, intended use and written rights before distribution.

## Build

Use separate dedicated origins with no account data or shared authentication. Local evaluation can use localhost; production-like private testing requires HTTPS.

    python3 scripts/build-private-game-embed.py --output-dir /tmp/lityfied-private-embed-1.0.0 --host-origin http://127.0.0.1:8080 --game-origin http://127.0.0.1:8081 --brand "Evaluation Partner"

The output must be empty and outside public/. The manifest records version, source commit, file sizes and SHA-256 digests. The generated host and game directories map to their exact origins. Partner branding is escaped text and studio credit is retained.

## Mandatory hosting security

Set the game response Content-Security-Policy header to frame-ancestors with the exact approved host origin. Do not set a conflicting X-Frame-Options header on the isolated evaluation game host. The host should itself deny framing. A plain server without these headers is not adequate for an authorized integration. Never weaken the public studio's existing frame-deny policy. Keep game storage isolated on a dedicated evaluation origin; browser storage may be restricted or partitioned.

The host loads an iframe with scripts and same-origin permissions because the games require scripts and may use local saves, but the two origins must differ. The sandbox disallows top-level navigation and popups. No player age inference or children's data is collected; these are adult-only games.

## Bridge

A fresh 128-bit session challenge is generated per load. Messages contain the SDK name, numeric protocol version, allowlisted game identifier and session. Both directions validate exact sender origin and Window source. The hello/ready handshake precedes optional metrics. Metrics enable at most one play-start per loaded game after the player's actual room/gate start or valid crystal move. No score, save, name, timestamp or locale is transmitted. The challenge is ephemeral, not a user identifier. The counter is memory-only, default off, resets on disable, and does not represent unique players.

The reference host is functional, not a portal-certified SDK or public embed offer. No controller mapping, ad-network integration, cross-device/cloud save, partner-platform approval, production partner delivery or commercial rights grant is implied. Review the existing package test scope for gameplay and controls.

## Verify

    CHROMIUM=/path/to/already-installed/chromium python3 scripts/verify-private-game-embed.py

The browser test uses distinct real loopback origins with response headers, verifies byte-reproducible data, three handshakes and actual input at desktop and mobile emulation, explicit metrics opt-in, forged message rejection, unauthorized frame rejection, memory-only host state, escaped brand and no outbound request or cookie. No physical-device or partner-platform certification is performed.
