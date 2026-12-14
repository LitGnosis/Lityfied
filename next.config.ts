import type { NextConfig } from 'next';

const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
];
const nextConfig: NextConfig = {
  headers: async () => [
    { source: '/:path*', headers: security },
    { source: '/', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    { source: '/creator-lab/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
  ],
  rewrites: async () => [
    { source: '/licensing', destination: '/universe/licensing.html' },
    { source: '/academy', destination: '/universe/academy.html' },
    { source: '/events', destination: '/universe/events.html' },
    { source: '/wholesale', destination: '/universe/wholesale.html' },
    { source: '/community', destination: '/universe/community.html' },
  ],
  redirects: async () => [
    { source: '/read', destination: '/universe/tales.html', permanent: false },
    { source: '/shop', destination: 'https://lit-gnosis.printify.me/products', permanent: false },
    { source: '/watch', destination: '/universe/tv.html', permanent: false },
    { source: '/play', destination: '/universe/arcade.html', permanent: false },
    { source: '/codex', destination: '/universe/continuum.html', permanent: false },
    { source: '/studios', destination: '/universe/studio.html', permanent: false },
    { source: '/guild', destination: '/creator-coop.html', permanent: false },
    { source: '/products/:path*', destination: '/', permanent: false },
    { source: '/cart', destination: '/', permanent: false },
    { source: '/checkout/:path*', destination: '/', permanent: false },
  ],
};
export default nextConfig;
