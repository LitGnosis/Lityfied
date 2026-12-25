# Adult Watch monetization — December 24, 2026

This release builds on the verified three-channel, 24/7 UTC virtual schedule and existing first-party viewing editions. It is not a licensed network with guaranteed impressions, paid advertisers, or feature-film-scale ad serving.

## Proven local release candidates
- PR #364: bounded server UTC refresh on visibility/reconnect, drift re-sync, rollover, frozen media watchdog and explicit fallback; actual 240p/360p HLS quality, captions, MP4 fallback, countdown and resume browser tests.
- PR #365: public /watch/advertise sponsor inquiry and official media kit; existing starting proposals ($150/week, $450/episode, $1,500/month), browser-local downloadable draft and visitor-initiated email. No invented rate or confirmed sponsor.
- PR #366: locally inspected VAST inline XML, bounded URL and XML validation, strict external/wrapper/interactive delivery denial, offline macro fixture substitution, actual first-party video preview. Root ads.txt and app-ads.txt explicitly use the IAB reserved no-seller placeholder. No external ad delivery or tracking.
- PR #367: consented, nonblocking adult static house cards after 90 eligible visible playback seconds and another 480 actual seconds per offer. Integrated creatives rotate the official book link and sponsor inquiry link. Only this tab's opted-in aggregate activity is counted; no video impressions, audience stats, persistence outside the tab or network metrics.
- PR #368: new isolated SQL **candidate**, not applied; disposable PGlite tests prove tenant isolation, replay/CAS, role/consent boundaries and permanently inactive ads. Existing hosted adult-account gate and private DB networking remain unchanged.
- Two native SVG QR assets generated offline (qrcode 8.2, BSD) and actual browser SVGs independently decoded at two sizes (zxing-cpp 2.3.0, Apache-2.0). Exact first-party QR targets /books and /studio-licensing/sponsor-one-sheet.pdf; the separately labeled inquiry link is /watch/advertise. No paid dependency or public external QR services. Adult-only optional panel, not a sponsor watermark.
- Eight additional Library of Congress official source-only references were reviewed through its National Film Registry public-domain list and San Francisco collection. Catalog now 24 entries: five exact previously verified silent NASA streams, 19 official source references. The prior 55 Archive candidate records were reviewed and none were approved for automatic direct playback. No library's collection membership substitutes for rights and actual stream checks.

## Deliberate production boundaries
- No unlicensed music, external ad tracker, external VAST request, advertiser agreement or commercial rights claim. No protected sample/CDN video masquerades as an original episode. No fake video ad impressions.
- No hosted watch data merge, sponsor database or safe owner-authenticated admin harvester is activated. Local schema is a migration candidate only; apply only after isolated hosted authorization, restricted grants, backups, retention and end-to-end two-account checks.
- No child-directed QR code, promotion, VAST, ad tracking or adult CTA. The existing isolated family routes remain unchanged.
- Existing Stripe and Render service remain unchanged; no paid APIs/subscriptions or live test charges. Nothing is billed from local preview or an inquiry.
