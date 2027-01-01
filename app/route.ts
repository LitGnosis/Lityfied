import { readFile } from 'node:fs/promises';
import path from 'node:path';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get('reader') === 'gnosis') {
    return new Response(null,{status:302,headers:{Location:'/books?reader=gnosis#reader-bonus','Cache-Control':'no-store'}});
  }
  try {
    const [watch, studio] = await Promise.all([
      readFile(path.join(process.cwd(), 'public', 'universe', 'tv.html'), 'utf8'),
      readFile(path.join(process.cwd(), 'public', 'index.html'), 'utf8'),
    ]);
    // A single reviewed catalog and player, now the front door as well as /watch.
    // Preserve the existing studio identity and locale discovery metadata.
    const identity = studio.match(/<script type="application\/ld\+json" id="studio-identity">[^<]*<\/script>/)?.[0] ?? '';
    const localeLinks = [...studio.matchAll(/<link rel="alternate" hreflang="[^"]+" href="[^"]+">/g)].map(m => m[0]).join('');
    const html = watch
      .replace(/<title>[^<]*<\/title>/, '<title>Lityfied Studio | Watch, Play, Create &amp; Learn</title>')
      .replace('https://lityfied.com/universe/tv.html', 'https://lityfied.com/')
      .replace('https://lityfied.com/universe/tv.html', 'https://lityfied.com/')
      .replace('content="Watch | Lityfied TV"', 'content="Lityfied Studio | Watch, Play, Create &amp; Learn"')
      .replace('</head>', localeLinks + identity + '<link rel="stylesheet" href="/universe/watch-app/frontdoor.css"></head>')
      .replace('<body class="metal-watch streaming-home">', '<body class="metal-watch streaming-home streaming-frontdoor">');
    return new Response(html, {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, max-age=0','X-Lityfied-Release':'lityfied-streaming-polish-20261224','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()','Content-Security-Policy':"default-src 'none'; script-src 'self' 'sha256-tfv0H4NzVpcQRVwPtyVYUtRBU1DrW3iz9iTfyvJfi9E='; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob: https://litgnosis.com https://assets.science.nasa.gov; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
  } catch {
    return new Response('Lityfied temporarily unavailable', {status:503, headers:{'Cache-Control':'no-store'}});
  }
}
