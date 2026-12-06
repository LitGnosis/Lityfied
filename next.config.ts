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
  rewrites: async () => ({
    beforeFiles: [{ source: '/', destination: '/creator-lab/index.html' }],
    afterFiles: [],
    fallback: [],
  }),
  redirects: async () => [
    { source: '/products/:path*', destination: '/', permanent: false },
    { source: '/cart', destination: '/', permanent: false },
    { source: '/checkout/:path*', destination: '/', permanent: false },
  ],
};
export default nextConfig;
