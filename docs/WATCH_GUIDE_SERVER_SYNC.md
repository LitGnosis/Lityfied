# Lityfied scheduled-TV server clock and discovery API
## Release
- GET /api/watch/live/guide: server UTC, exact current program offset, remaining time, percentage, and four upcoming entries for each reviewed virtual channel.
- GET /api/watch/tv-feed.json: same live schedule with explicit web-discovery and separate licensing terms. This is not a certified Roku/Fire TV app, live transport stream, or redistributable feed.
- /watch/live and /watch/tv: preserves the existing #342 anonymous no-cookie same-origin /feed/utc-clock sync once at entry, once a minute while visible, and on visibility return. A monotonic clock advances from the server sample. Offline/device-clock fallback is explicitly labeled; the last valid sync is retained for up to three minutes on a transient failure. Network and buffering latency mean exact frame sync cannot be guaranteed. No media relay or new paid infrastructure.
- /watch/kids: existing first-party Glowville illustrated story and local family games, using the existing strict family CSP with no connect, workers, ad, payment, or adult account runtime. This is a storybook entrance, not a family FAST channel or PIN-gated profile.
- /watch/studio: existing private, local creator channel builder, no implicit publication, remote fetch, or background import.
## Safety and remaining work
Two actual channels are published; do not repurpose unrelated titles or classify unreviewed media as Everyone to pad the channel count. Missing Sound, Indie Cinema and Lil Lit linear lineups require distinct cleared programs with measured durations and editorial age review. The current guide has no ads, no fabricated audience metrics, no third-party channels, and no account mutation. Account-backed PIN, database age filtering, persistent moderation/reporting and watch parties are not implemented by this change. Existing Stripe and account code are untouched. No new subscription, CDN or billing configuration.
## Test
Run node --test tests/watch-guide-api.test.mjs (Node 24). Then run the existing full production regression suite and actual media/browser tests before deployment.
