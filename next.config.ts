import type { NextConfig } from 'next';

const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Begin with a short host-only HSTS policy; no preload or subdomain scope.
  { key: 'Strict-Transport-Security', value: 'max-age=86400' },
];
const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [
    { source: '/:path*', headers: security },
    // API results may contain transactional or operational status. Never enter
    // them in shared caches or search indexes; payment state remains unchanged.
    { source: '/api/:path*', headers: [
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ] },
    ...['/facilitators', '/policies', '/partners', '/es/partners', '/pt/partners', '/fr/partners', '/hi/partners', '/ja/partners'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ] })),

    // Public adult business inquiry pages use reviewed first-party scripts/styles.
    // Same-origin capability GET (and eventual gated fetch POST) only; manual
    // email drafts remain navigation, never native form submission. No widget,
    // external script, media, frame or worker while intake is unavailable.
    ...['/licensing','/universe/licensing.html','/wholesale','/universe/wholesale.html','/events','/universe/events.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),

    // The separate adult Creator Guild prepares local drafts and explicitly
    // fetches a reviewed first-party regional text kit; it has no intake form.
    ...['/guild','/universe/guild.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),

    // Existing adult/general public catalog pages, including their route aliases.
    // Watch's one existing inline local-resume script is pinned by its exact hash.
    // The player loads only first-party HLS; published Lit Gnosis audio is the sole
    // additional media origin. Inline styles are needed by the existing catalog markup.
    ...['/watch','/universe/tv.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self' 'sha256-tfv0H4NzVpcQRVwPtyVYUtRBU1DrW3iz9iTfyvJfi9E='; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob: https://litgnosis.com https://assets.science.nasa.gov; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    // The five released first-party title pages use only local scripts,
    // styles, art, captions and video. Keep optional local progress working.
    ...['borrowed-door','studio-ident','programming-teaser','vespera-seventh-window'].map(slug => ({ source: '/universe/watch-'+slug+'.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    ...['/play','/arcade','/universe/arcade.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    ...['/invest','/universe/invest.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; style-src 'self'; img-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    ...['/rights','/universe/rights.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self' 'sha256-eKbaZHacLV8uyXzWczgzPhiIIjATUBHg37cASwz3wVA='; img-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    // A private browser-only campaign planner: do not advertise its working data.
    { source: '/corporate/sponsor-campaign.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ] },
    // Creator submission review stays entirely local and out of public indexing.
    { source: '/universe/creator-review.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ] },
    // Public creator introduction: browser-local drafts only, no uploads or provider calls.
    ...['/watch/independent','/universe/independent-creators.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    ...['/watch/advertise','/universe/watch-advertise.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    // Isolated adult, explicitly requested, non-measuring first-party bumper demo.
    ...['/watch/advertise/demo','/universe/house-delivery/demo.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; media-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Robots-Tag', value: 'noindex, follow' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    ...['/watch/originals','/universe/lit-gnosis-originals.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; frame-src https://www.youtube-nocookie.com; media-src 'none'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    ...['/watch/open-catalog','/universe/open-catalog.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self' https://assets.science.nasa.gov; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    // Standalone adult educational interviews; exact reviewed publisher media only.
    ...['/watch/public-domain','/universe/public-domain.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self' https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013500/a013584/GarvinVenuslecture2.mp4 https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013100/a013166/TWITTER_720_13166_NASAClean_twitter_720.mp4; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    ...['/watch/wisdom','/universe/wisdom.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; frame-src https://drive.google.com/file/d/1qLSbNEhxn4KCdgQbM-uSU0EJv6bKmy8V/preview https://drive.google.com/file/d/1MUHD6PRmAaTVLZc9I3AbPYzUuyyND7R1/preview; media-src 'none'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    ...['/watch/mindset','/universe/mindset.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self' https://peertube.beeldengeluid.nl/static/webseed/10e8d4ab-7007-40c8-84b2-eab301d8f181-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/305df4b1-5001-4b9d-81c2-11cb0be5047e-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/95a2b105-2eef-4ccf-acf7-a833fd0c340d-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/67d535d1-f98c-4612-bd6a-8b2749ca102b-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/1ab7942f-4b91-401b-8df7-f7c157aae6a6-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/409c9d19-0410-4ad9-8d57-b10be60c1356-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/00f71ebe-5094-495a-b485-f7051ea470de-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/c2bf160e-1053-41cd-b07b-e12898151477-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/83b2a57b-e98f-4906-a5a3-c850704748b6-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/2e583ea5-5152-4238-ae55-098673128c30-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/e77ec18e-b93c-464d-b7aa-1921caaf2b05-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/2b1b69e0-e9f1-4ece-ae59-f8abd1dcf9df-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/ee161204-9d06-45da-8b4a-ae167f9b167a-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/622350d8-76e4-4dbd-9b9f-76d363824c14-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/32178cd5-3e96-45fa-9958-ae092c14eabb-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/cfcce31c-886b-4a50-b858-b98cfd4d8809-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/ec70c032-d7a3-4615-820a-c990659bad16-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/90db8979-27f7-4387-a43d-a47f6bf25c40-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/73d31ca0-6594-42c1-ba92-9241ae16d540-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/e030bcb1-90ed-4641-a114-537da9a0789a-1080.mp4; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    { source: '/universe/watch-party/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Cache-Control', value: 'no-store, private' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    ...['/watch/shorts','/universe/shorts.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self' blob:; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    ...['/watch/live','/watch/tv','/universe/live-guide.html','/universe/tv-mode.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self' https://litgnosis.com https://assets.science.nasa.gov https://peertube.beeldengeluid.nl/static/webseed/10e8d4ab-7007-40c8-84b2-eab301d8f181-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/305df4b1-5001-4b9d-81c2-11cb0be5047e-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/95a2b105-2eef-4ccf-acf7-a833fd0c340d-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/67d535d1-f98c-4612-bd6a-8b2749ca102b-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/1ab7942f-4b91-401b-8df7-f7c157aae6a6-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/409c9d19-0410-4ad9-8d57-b10be60c1356-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/00f71ebe-5094-495a-b485-f7051ea470de-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/c2bf160e-1053-41cd-b07b-e12898151477-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/83b2a57b-e98f-4906-a5a3-c850704748b6-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/2e583ea5-5152-4238-ae55-098673128c30-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/e77ec18e-b93c-464d-b7aa-1921caaf2b05-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/2b1b69e0-e9f1-4ece-ae59-f8abd1dcf9df-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/ee161204-9d06-45da-8b4a-ae167f9b167a-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/622350d8-76e4-4dbd-9b9f-76d363824c14-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/32178cd5-3e96-45fa-9958-ae092c14eabb-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/cfcce31c-886b-4a50-b858-b98cfd4d8809-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/ec70c032-d7a3-4615-820a-c990659bad16-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/90db8979-27f7-4387-a43d-a47f6bf25c40-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/73d31ca0-6594-42c1-ba92-9241ae16d540-1080.mp4 https://peertube.beeldengeluid.nl/static/webseed/e030bcb1-90ed-4641-a114-537da9a0789a-1080.mp4; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    // Isolated local creator studio: uploaded assets and exports remain on-device.
    ...['/watch/studio/create','/universe/anime-studio.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Cache-Control', value: 'no-store' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ] })),
    ...['/watch/creators','/watch/studio','/universe/creator-channels.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Cache-Control', value: 'no-store' }, { key: 'X-Robots-Tag', value: 'noindex,nofollow' },
    ] })),
    { source: '/universe/listen.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src https://litgnosis.com; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    // Deny frames everywhere except Daily Ritual and these four standalone public adult games.
    { source: '/:path((?!embed/ritual(?:/index\\.html)?$|universe/games/(?:fog-drift|tower-of-illusions|boundary-blitz|sovereign-aura)/index\\.html$).*)', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
    ...['fog-drift','tower-of-illusions','boundary-blitz','sovereign-aura'].map(slug => ({ source: '/universe/games/'+slug+'/index.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors *" },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' },
    ] })),
    // Direct adult network pages isolate same-origin API access from offline embeds and family content.
    ...['/universe/games/sovereign-aura/online/:path*','/adult/account/:path*','/adult/leaderboard/:path*'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' }, { key: 'Cache-Control', value: 'no-store, private' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ] })),
    { source: '/adult/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store, private' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Referrer-Policy', value: 'no-referrer' }] },
    // Sandboxed public adult embeds may have an opaque origin. Only their reviewed static JS is cross-origin readable.
    ...['fog-drift','tower-of-illusions','boundary-blitz','sovereign-aura'].flatMap(slug=>['game.js','game-core.js'].map(file=>({source:'/universe/games/'+slug+'/'+file,headers:[{key:'Access-Control-Allow-Origin',value:'*'}]}))),
    { source: '/universe/arcade-submit/index.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' }, { key: 'Cache-Control', value: 'no-store' },
    ] },
    // Completely separate kid-safe route, never frameable, never commercial.
    { source: '/family/lantern-valley-light-weaver/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' },
    ] },
    ...['/embed/ritual', '/embed/ritual/index.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'sha256-s9Dnkv0bI6+6ewRoTKDsir0yEHjwP1XG0//tw98hKms='; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors *" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ] })),
    // The family landing and its story player are independent documents, not React commerce.
    ...['/lil-lit', '/universe/lil-lit.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; style-src 'sha256-hn3UzEdnsZwx/WkOi8wWZnuRnTGIdjVeSO0W/UfQum8='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' },
    ] })),
    { source: '/universe/glowville-lanterns.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' },
    ] },
    { source: '/watch/kids', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Cache-Control', value: 'no-store' },
    ] },
    { source: '/universe/glowville-game.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'sha256-EWgkcIO7AboNBsToViZguKGzlnzfQzHo4o4Xw+XTbHQ='; style-src 'sha256-aL0yeXPQRBgFp8s/oCHv55D4iSeVpi9IAtl1k5pj4RY='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' },
    ] },
    // The commercial studio's current browser tools prepare editable email drafts
    // and local downloads; playback and same-origin captions remain available.
    { source: '/commercial-studio.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; font-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/studio-licensing/media-credits.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; style-src 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/.well-known/security.txt', headers: [
      { key: 'Content-Type', value: 'text/plain; charset=utf-8' },
      { key: 'Cache-Control', value: 'public, max-age=3600' },
    ] },
    // Standalone family release; no adult app runtime, cache, workers or connections.
    { source: '/family/lil-lit-coloring/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'sha256-TjUgfAIhAEES+SICMp4C2YcxF5NQLn6NjDHmhQwkCgU='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/family/lil-lit-memory/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'sha256-hBfvTN9mCPDsvWp2kHu2BHyLz6psgXkMqoNKWfUxVz8='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/family/glowville-world/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'sha256-l3gozrno3pHdsNRNWvb2WryC75ZpuuQ9Mk0gcXjfaQM='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/family/breathes-balloon-adventure/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'sha256-ngP4u5fhSnM/mTz6xQAglA8WPtHud61N5/C5Fo+LlfQ='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/family/sprouts-garden/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'sha256-UskPiXQmhS1xOnkp6NtzLfh6WJftyHkbjh6o3v/8lMs='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/family/bubbles-pop/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'sha256-5fqb+gMBKtgQzATlqANNtxMWNf//oqz4dNeNjAG2S5g='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/family/coiny-treasure-island/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'sha256-rJuaqMfh4XG6djrInu2uytcJFSo0zedsnoVDVC1G/iQ='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/family/lantern-valley-racers/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'sha256-UFkWBfAzZ+esyAVt7R9y5Q1GNiRTgU3ECwX1TflzYjw='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/family/lantern-valley-rescue/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'sha256-XJWIXmyjmu/VgiJ8daC1O4Ii2swLVFd9D3pCXE/XHuU='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/family/glowville-mini-golf/index.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'sha256-DfTiuq9x2LwW+qcPnp92d4GGCbRKJkSPsyLKUXY8qQI='; style-src 'sha256-vbe9M4GjkDQx5AKMvW1j0ST73g6/ROI85iRo6AZja0g='; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
    { source: '/illumination/manifest.webmanifest', headers: [{ key: 'Content-Type', value: 'application/manifest+json' }] },
    { source: '/illumination/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, max-age=0, must-revalidate' }] },
    { source: '/studio-licensing/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ] },
    // Adult-only standalone creative showcase; native first-party playback, no scripts or connections.
    ...['/studio-licensing/creative-reel', '/studio-licensing/creative-reel.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'none'; style-src 'self'; img-src 'self'; media-src 'self'; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' },
    ] })),
    { source: '/universe/hls/borrowed-door/:fragment([0-9]+p-[0-9]+\\.m4s)', headers: [{ key: 'Content-Type', value: 'video/mp4' }] },
    { source: '/schema.json', headers: [{ key: 'Content-Type', value: 'application/ld+json; charset=utf-8' }, { key: 'Link', value: '<https://lityfied.com/universe/entity-schema.jsonld>; rel="canonical"' }] },
    { source: '/', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    { source: '/clippers', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ] },
    // Dedicated adult workspace: no global CSP changes and no children routes.
    ...['/ai-studio', '/ai-studio/:path*'].map(source => ({ source, headers: [
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ] })),
    ...['/ai-studio/local-ml-worker.js', '/ai-studio/neural-audio-worker.js'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] })),
    // Adult-only, explicit local camera start; never grant camera on family or sibling pages.
    { source: '/pose-capture/index.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" },
      { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
      { key: 'Cache-Control', value: 'no-store' },
    ] },
    // Explicit adult-only, local capture. All other pages retain microphone denial.
    { source: '/record-offer/index.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; media-src blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' }, { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Content-Type-Options', value:'nosniff' },
    ] },
    // Public immutable-version runtime only; no user data or models are cached here.
    { source: '/ai-studio/model-runtime/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, s-maxage=86400' }] },
    { source: '/pose-capture/vendor/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, s-maxage=86400' }] },
    { source: '/creator-lab/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    { source: '/creator-lab/editor/index.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Cache-Control', value: 'no-store' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ] },
    { source: '/creator-lab/wan-demo.html', headers: [
      { key:'Content-Security-Policy', value:"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; media-src blob:; connect-src https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key:'Permissions-Policy', value:'camera=(), microphone=(), geolocation=(), payment=()' },
      { key:'Referrer-Policy', value:'no-referrer' }, { key:'Cache-Control', value:'no-store' }, { key:'X-Robots-Tag', value:'noindex, nofollow' },
    ] },
    ...['/creator-lab/commercial-workflow.html', '/creator-lab/localization.html', '/creator-lab/graphics-workflow.html', '/creator-lab/screenplay.html', '/creator-lab/campaign-kit.html', '/creator-lab/carousel-workflow.html', '/creator-lab/motion-bridge.html', '/creator-lab/story-director.html'].map(source => ({source,headers:[
      { key:'Content-Security-Policy', value:"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'none'; worker-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key:'Permissions-Policy', value:'camera=(), microphone=(), geolocation=(), payment=()' },
      { key:'Referrer-Policy', value:'no-referrer' },
      { key:'Cache-Control', value:'no-store' },
    ] })),
    { source: '/creator-lab/longform-tools/:path*', headers: [
      { key: 'Content-Type', value: 'text/plain; charset=utf-8' },
      { key: 'Content-Disposition', value: 'attachment' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" },
      { key: 'Cache-Control', value: 'no-store' },
    ] },
    { source: '/creator-lab/longform-tools/Lityfied_Local_Film_Production_Pack.zip', headers: [{ key: 'Content-Type', value: 'application/zip' }, { key: 'Content-Disposition', value: 'attachment; filename=Lityfied_Local_Film_Production_Pack.zip' }] },
    // The local planning tool handles unpublished working data; no form
    // submission or browser connect capability is necessary.
    { source: '/creator-lab/production.html', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ] },
    // Local authoring and interactive adult demos require no network submission.
    ...['/creator-lab/showrunner-kit.html', '/universe/branded-worlds/index.html'].map(source => ({ source, headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
      { key: 'Cache-Control', value: 'no-store' },
    ] })),
    // Publish only content-addressed, never-overwritten files in this directory.
    { source: '/media/fingerprinted/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
  rewrites: async () => [
    { source: '/watch/advertise/demo', destination: '/universe/house-delivery/demo.html' },
    { source: '/watch/advertise', destination: '/universe/watch-advertise.html' },
    { source: '/watch/originals', destination: '/universe/lit-gnosis-originals.html' },
    { source: '/watch/independent', destination: '/universe/independent-creators.html' },
    { source: '/watch/open-catalog', destination: '/universe/open-catalog.html' },
    { source: '/watch/mindset', destination: '/universe/mindset.html' },
    { source: '/watch/public-domain', destination: '/universe/public-domain.html' },
    { source: '/watch/wisdom', destination: '/universe/wisdom.html' },
    { source: '/watch/shorts', destination: '/universe/shorts.html' },
    { source: '/watch/kids', destination: '/universe/glowville-lanterns.html' },
    { source: '/watch/live', destination: '/universe/live-guide.html' },
    { source: '/watch/tv', destination: '/universe/tv-mode.html' },
    { source: '/watch/studio/create', destination: '/universe/anime-studio.html' },
    { source: '/watch/studio', destination: '/universe/creator-channels.html' },
    { source: '/watch/creators', destination: '/universe/creator-channels.html' },
    { source: '/ai-studio', destination: '/ai-studio/index.html' },
    { source: '/es/partners', destination: '/universe/partners-es.html' },
    { source: '/pt/partners', destination: '/universe/partners-pt.html' },
    { source: '/fr/partners', destination: '/universe/partners-fr.html' },
    { source: '/hi/partners', destination: '/universe/partners-hi.html' },
    { source: '/ja/partners', destination: '/universe/partners-ja.html' },

    { source: '/policies', destination: '/universe/policies.html' },
    { source: '/facilitators', destination: '/universe/facilitators.html' },
    { source: '/joey-sosa', destination: '/universe/joey-sosa-en.html' },
    { source: '/es/joey-sosa', destination: '/universe/joey-sosa-es.html' },
    { source: '/pt/joey-sosa', destination: '/universe/joey-sosa-pt.html' },
    { source: '/fr/joey-sosa', destination: '/universe/joey-sosa-fr.html' },
    { source: '/hi/joey-sosa', destination: '/universe/joey-sosa-hi.html' },
    { source: '/ja/joey-sosa', destination: '/universe/joey-sosa-ja.html' },
    { source: '/links', destination: '/universe/links.html' },
    { source: '/deals', destination: '/universe/deals.html' },
    { source: '/global', destination: '/universe/global-en.html' },
    { source: '/es/global', destination: '/universe/global-es.html' },
    { source: '/pt/global', destination: '/universe/global-pt.html' },
    { source: '/fr/global', destination: '/universe/global-fr.html' },
    { source: '/hi/global', destination: '/universe/global-hi.html' },
    { source: '/ja/global', destination: '/universe/global-ja.html' },
    { source: '/ar/global', destination: '/universe/global-ar.html' },
    { source: '/de/global', destination: '/universe/global-de.html' },
    { source: '/ko/global', destination: '/universe/global-ko.html' },
    { source: '/id/global', destination: '/universe/global-id.html' },
    { source: '/clippers', destination: '/clippers.html' },
    { source: '/creator-services', destination: '/creator-services.html' },
    { source: '/embed/ritual', destination: '/embed/ritual/index.html' },
    { source: '/books', destination: '/books.html' },
    { source: '/studio-editor', destination: '/studio-editor.html' },
    { source: '/franchise-encyclopedia', destination: '/franchise-encyclopedia/index.html' },
    { source: '/invest', destination: '/universe/invest.html' },
    { source: '/rights', destination: '/universe/rights.html' },
    { source: '/search', destination: '/studio-discovery/search.html' },
    { source: '/divisions', destination: '/corporate/divisions.html' },
    { source: '/agencies', destination: '/corporate/agencies.html' },
    { source: '/trust', destination: '/corporate/trust.html' },
    { source: '/gaming', destination: '/corporate/gaming.html' },
    { source: '/developers', destination: '/corporate/developers.html' },
    { source: '/distribution', destination: '/corporate/distribution.html' },
    { source: '/acquisitions', destination: '/corporate/acquisitions.html' },
    { source: '/co-production', destination: '/corporate/co-production.html' },
    { source: '/newsroom', destination: '/studio-discovery/newsroom.html' },
    { source: '/guild', destination: '/universe/guild.html' },
    { source: '/lil-lit', destination: '/universe/lil-lit.html' },
    { source: '/ar/continuum', destination: '/universe/continuum-ar.html' },
    { source: '/de/continuum', destination: '/universe/continuum-de.html' },
    { source: '/ko/continuum', destination: '/universe/continuum-ko.html' },
    { source: '/id/continuum', destination: '/universe/continuum-id.html' },
    { source: '/es/continuum', destination: '/universe/continuum-es.html' },
    { source: '/pt/continuum', destination: '/universe/continuum-pt.html' },
    { source: '/hi/continuum', destination: '/universe/continuum-hi.html' },
    { source: '/ja/continuum', destination: '/universe/continuum-ja.html' },
    { source: '/fr/continuum', destination: '/universe/continuum-fr.html' },
    { source: '/founder', destination: '/universe/founder.html' },
    { source: '/partners', destination: '/universe/partners.html' },
    { source: '/press', destination: '/universe/press.html' },
    { source: '/shop', destination: '/universe/shop.html' },
    { source: '/shop/deck-previews', destination: '/universe/deck-previews.html' },
    { source: '/schema.json', destination: '/universe/entity-schema.jsonld' },
    { source: '/licensing', destination: '/universe/licensing.html' },
    { source: '/studio-licensing', destination: '/studio-licensing/index.html' },
    { source: '/studio-licensing/creative-reel', destination: '/studio-licensing/creative-reel.html' },
    { source: '/academy', destination: '/universe/academy.html' },
    { source: '/events', destination: '/universe/events.html' },
    { source: '/wholesale', destination: '/universe/wholesale.html' },
    { source: '/community', destination: '/universe/community.html' },
  ],
  redirects: async () => [
    // Redirect the disabled legacy storefront to the verified retailer-backed shop.
    { source: '/products/:path*', destination: '/shop', permanent: false },
    { source: '/cart', destination: '/shop', permanent: false },
    { source: '/checkout', destination: '/shop', permanent: false },
    { source: '/creator-lab/film-pilot.html', destination: '/creator-lab/screenplay.html', permanent: false },
    { source: '/creator-lab/film-pilot', destination: '/creator-lab/screenplay.html', permanent: false },
    { source: '/certify', destination: '/licensing', permanent: false },
    { source: '/universe/certify.html', destination: '/licensing', permanent: false },

    { source: '/ip', destination: '/rights', permanent: true },
    { source: '/ip-catalog', destination: '/rights', permanent: true },
    { source: '/corporate', destination: '/invest', permanent: true },
    { source: '/sponsorships', destination: '/sponsors', permanent: true },
    { source: '/universe/partners.html', destination: '/partners', permanent: true },
    { source: '/universe/partners-es.html', destination: '/es/partners', permanent: true },
    { source: '/universe/partners-pt.html', destination: '/pt/partners', permanent: true },
    { source: '/universe/partners-fr.html', destination: '/fr/partners', permanent: true },
    { source: '/universe/partners-hi.html', destination: '/hi/partners', permanent: true },
    { source: '/universe/partners-ja.html', destination: '/ja/partners', permanent: true },

    { source: '/privacy', destination: '/policies#privacy', permanent: true },
    { source: '/terms', destination: '/policies#terms', permanent: true },
    { source: '/security.txt', destination: '/.well-known/security.txt', permanent: true },
    { source: '/legal/privacy', destination: '/policies#privacy', permanent: true },
    { source: '/legal/returns', destination: '/policies#refunds', permanent: true },
    { source: '/legal/terms', destination: '/policies#terms', permanent: true },
    { source: '/support', destination: '/policies#support', permanent: true },

    { source: '/universe/policies.html', destination: '/policies', permanent: true },
    { source: '/universe/facilitators.html', destination: '/facilitators', permanent: true },
    { source: '/universe/joey-sosa-en.html', destination: '/joey-sosa', permanent: true },
    { source: '/universe/joey-sosa-es.html', destination: '/es/joey-sosa', permanent: true },
    { source: '/universe/joey-sosa-pt.html', destination: '/pt/joey-sosa', permanent: true },
    { source: '/universe/joey-sosa-fr.html', destination: '/fr/joey-sosa', permanent: true },
    { source: '/universe/joey-sosa-hi.html', destination: '/hi/joey-sosa', permanent: true },
    { source: '/universe/joey-sosa-ja.html', destination: '/ja/joey-sosa', permanent: true },
    { source: '/clippers.html', destination: '/clippers', permanent: true },
    { source: '/creator-services.html', destination: '/creator-services', permanent: true },
    { source: '/illumination', destination: '/illumination/index.html', permanent: false },
    { source: '/investors', destination: '/invest', permanent: true },
    { source: '/flyer', destination: 'https://litgnosis.com/flyer', permanent: true },
    { source: '/educators', destination: 'https://litgnosis.com/educators', permanent: true },
    { source: '/sell-sheet', destination: 'https://litgnosis.com/sell-sheet', permanent: true },
    { source: '/universe', destination: '/universe.html', permanent: true },
    { source: '/glowville-game.html', destination: 'https://litgnosis.com/glowville-game.html', permanent: false },
    { source: '/creator-lab/editor', destination: '/creator-lab/editor/index.html', permanent: false },
    { source: '/creator-lab', destination: '/creator-lab/landing.html', permanent: true },
    { source: '/universe/creator-lab.html', destination: '/creator-lab/landing.html', permanent: true },
    { source: '/read', destination: '/universe/tales.html', permanent: false },
    { source: '/watch', destination: '/universe/tv.html', permanent: false },
    { source: '/listen', destination: '/universe/listen.html', permanent: false },
    { source: '/play', destination: '/universe/arcade.html', permanent: false },
    { source: '/arcade', destination: '/universe/arcade.html', permanent: false },
    { source: '/arcade/submit', destination: '/universe/arcade-submit/index.html', permanent: false },
    ...['fog-drift','tower-of-illusions','boundary-blitz','sovereign-aura'].map(slug=>({source:'/arcade/play/'+slug,destination:'/universe/games/'+slug+'/index.html',permanent:false})),
    { source: '/codex', destination: '/universe/continuum.html', permanent: false },
    { source: '/faceless', destination: '/commercial-studio.html#faceless-production', permanent: false },
    { source: '/studios', destination: '/universe/studio.html', permanent: false },
    { source: '/products/:path*', destination: '/', permanent: false },
    { source: '/cart', destination: '/', permanent: false },
    { source: '/checkout/:path*', destination: '/', permanent: false },
  ],
};
export default nextConfig;

