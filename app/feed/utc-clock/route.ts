// Public stateless clock only. No account, request input, external fetch, or storage.
export const dynamic = 'force-dynamic';
export function GET() {
  return Response.json({epochMs:Date.now()}, {headers:{
    'Cache-Control':'no-store, no-cache, max-age=0, must-revalidate',
    'CDN-Cache-Control':'no-store',
    'Cloudflare-CDN-Cache-Control':'no-store',
    'X-Robots-Tag':'noindex, nofollow',
    'X-Content-Type-Options':'nosniff',
    'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
  }});
}
