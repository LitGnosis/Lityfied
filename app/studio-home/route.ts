import { readFile } from 'node:fs/promises';
import path from 'node:path';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  const html = await readFile(path.join(process.cwd(), 'public', 'index.html'), 'utf8');
  return new Response(html.replace('rel="canonical" href="https://lityfied.com/"', 'rel="canonical" href="https://lityfied.com/studio-home"')
    .replace('property="og:url" content="https://lityfied.com/"','property="og:url" content="https://lityfied.com/studio-home"'), {
    headers: {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, max-age=0',
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; media-src 'self' blob: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"}
  });
}
