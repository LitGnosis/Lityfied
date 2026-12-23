# Public media discovery feed

GET /feed/mrss renders RSS 2.0 + [Media RSS](https://www.rssboard.org/media-rss) from the verified screening technical manifest, restricted to its five reviewed public title pages and their exact public files. Discover it from the screening slate. The route returns HTTP 503 without internal error details if required metadata is missing or inconsistent. It uses no credentials, external services, analytics or new dependencies.

The feed is **not a broadcast/FAST delivery package**, sublicense, platform approval or authorization to redistribute. Its public MP4 assets are viewing copies, not delivery masters. Explicit rights/delivery review remains mandatory. The portfolio showreel is omitted because its mixed compilation is not a licensable individual title. The development teaser and studio ident are samples. The route omits unknown industry identifiers, unverified dates, audio languages, ratings, broadcast specifications and translations. Actual timed-text links are exposed as WebVTT; no certified SDH, localization or dubbing claims are made.

Run the route and XML smoke verification with `python scripts/mrss-discovery-smoke.py` after dependency installation.
