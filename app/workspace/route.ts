import { readFile } from 'node:fs/promises';
import path from 'node:path';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const html = await readFile(path.join(process.cwd(), 'public', 'creator-lab', 'index.html'), 'utf8');
    return new Response(html, {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, max-age=0','X-Lityfied-Release':'lityfied-workspace-nav-20261208','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; media-src 'self' blob: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"}});
  } catch {
    return new Response('Creator Lab temporarily unavailable', {status:503, headers:{'Cache-Control':'no-store'}});
  }
}
