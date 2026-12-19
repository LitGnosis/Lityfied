import { readFile } from 'node:fs/promises';
import path from 'node:path';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get('reader') === 'gnosis') {
    return new Response(null,{status:302,headers:{Location:'/books?reader=gnosis#reader-bonus','Cache-Control':'no-store'}});
  }
  try {
    const html = await readFile(path.join(process.cwd(), 'public', 'index.html'), 'utf8');
    return new Response(html, {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, max-age=0','X-Lityfied-Release':'lityfied-continuum-frontdoor-20261213','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; media-src 'self' blob: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"}});
  } catch {
    return new Response('Lityfied temporarily unavailable', {status:503, headers:{'Cache-Control':'no-store'}});
  }
}
