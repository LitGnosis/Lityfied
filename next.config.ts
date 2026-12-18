import type { NextConfig } from 'next';

const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
];
const nextConfig: NextConfig = {
  headers: async () => [
    { source: '/:path*', headers: security },
    { source: '/studio-licensing/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" },
      { key: 'Referrer-Policy', value: 'no-referrer' },
    ] },
    { source: '/schema.json', headers: [{ key: 'Content-Type', value: 'application/ld+json; charset=utf-8' }, { key: 'Link', value: '<https://lityfied.com/universe/entity-schema.jsonld>; rel="canonical"' }] },
    { source: '/', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    { source: '/creator-lab/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
  ],
  rewrites: async () => [
    { source: '/franchise-encyclopedia', destination: '/franchise-encyclopedia/index.html' },
    { source: '/invest', destination: '/universe/invest.html' },
    { source: '/rights', destination: '/universe/rights.html' },
    { source: '/guild', destination: '/universe/guild.html' },
    { source: '/lil-lit', destination: '/universe/lil-lit.html' },
    { source: '/es/continuum', destination: '/universe/continuum-es.html' },
    { source: '/pt/continuum', destination: '/universe/continuum-pt.html' },
    { source: '/hi/continuum', destination: '/universe/continuum-hi.html' },
    { source: '/ja/continuum', destination: '/universe/continuum-ja.html' },
    { source: '/fr/continuum', destination: '/universe/continuum-fr.html' },
    { source: '/founder', destination: '/universe/founder.html' },
    { source: '/partners', destination: '/universe/partners.html' },
    { source: '/press', destination: '/universe/press.html' },
    { source: '/shop/deck-previews', destination: '/universe/deck-previews.html' },
    { source: '/schema.json', destination: '/universe/entity-schema.jsonld' },
    { source: '/licensing', destination: '/universe/licensing.html' },
    { source: '/studio-licensing', destination: '/studio-licensing/index.html' },
    { source: '/certify', destination: '/universe/certify.html' },
    { source: '/academy', destination: '/universe/academy.html' },
    { source: '/events', destination: '/universe/events.html' },
    { source: '/wholesale', destination: '/universe/wholesale.html' },
    { source: '/community', destination: '/universe/community.html' },
  ],
  redirects: async () => [
    { source: '/flyer', destination: 'https://litgnosis.com/flyer', permanent: true },
    { source: '/educators', destination: 'https://litgnosis.com/educators', permanent: true },
    { source: '/sell-sheet', destination: 'https://litgnosis.com/sell-sheet', permanent: true },
    { source: '/universe', destination: '/universe.html', permanent: true },
    { source: '/glowville-game.html', destination: 'https://litgnosis.com/glowville-game.html', permanent: false },
    { source: '/creator-lab', destination: '/creator-lab/landing.html', permanent: true },
    { source: '/universe/creator-lab.html', destination: '/creator-lab/landing.html', permanent: true },
    { source: '/read', destination: '/universe/tales.html', permanent: false },
    { source: '/shop', destination: 'https://lit-gnosis.printify.me/products', permanent: false },
    { source: '/watch', destination: '/universe/tv.html', permanent: false },
    { source: '/listen', destination: '/universe/tv.html#listen', permanent: false },
    { source: '/play', destination: '/universe/arcade.html', permanent: false },
    { source: '/codex', destination: '/universe/continuum.html', permanent: false },
    { source: '/studios', destination: '/universe/studio.html', permanent: false },
    { source: '/products/:path*', destination: '/', permanent: false },
    { source: '/cart', destination: '/', permanent: false },
    { source: '/checkout/:path*', destination: '/', permanent: false },
  ],
};
export default nextConfig;

