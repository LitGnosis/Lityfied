import { readFile } from 'node:fs/promises';
import path from 'node:path';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const html = await readFile(path.join(process.cwd(), 'public', 'games', 'lit-gnosis-solitaire', 'index.html'), 'utf8');
    return new Response(html, {headers:{
      'Content-Type':'text/html; charset=utf-8',
      'Cache-Control':'no-store, max-age=0',
      'X-Content-Type-Options':'nosniff',
      'X-Lityfied-Release':'lit-gnosis-solitaire-20261220',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      'Referrer-Policy':'no-referrer'
    }});
  } catch {
    return new Response('Solitaire temporarily unavailable', {status:503, headers:{'Cache-Control':'no-store'}});
  }
}
