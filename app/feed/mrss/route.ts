import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const origin = 'https://lityfied.com';
const notice = 'Public viewing and partner discovery only. This is not a broadcast delivery feed or permission to download, redistribute, sublicense, monetize or commercially use the material. Request separate title-specific rights and delivery approval at https://lityfied.com/rights.';
const entries = {
  'programming-episode-one': ['universe/watch-programming-episode-one.html', 'universe/programming-episode-one/episode.mp4', 'universe/programming-episode-one/poster.webp', 'full', ['universe/programming-episode-one/en.vtt']],
  'borrowed-door': ['universe/watch-borrowed-door.html', 'universe/the-borrowed-door.mp4', 'universe/studio-front/borrowed-door-poster.webp', 'full', ['universe/the-borrowed-door-en.vtt', 'universe/the-borrowed-door-es.vtt']],
  'studio-ident': ['universe/watch-studio-ident.html', 'universe/lityfied-studio-ident.mp4', 'universe/studio-front/ident.webp', 'sample', ['universe/lityfied-studio-ident-en.vtt', 'universe/lityfied-studio-ident-es.vtt']],
  'programming-teaser': ['universe/watch-programming-teaser.html', 'universe/studio-front/programming-teaser-inline.mp4', 'universe/studio-front/hero-studio.webp', 'sample', []],
  'vespera-seventh-window': ['universe/watch-vespera-seventh-window.html', 'universe/friday-lore/vespera-and-the-seventh-window/short.mp4', 'universe/friday-lore/vespera-and-the-seventh-window/poster.jpg', 'full', ['universe/friday-lore/vespera-and-the-seventh-window/en.vtt', 'universe/friday-lore/vespera-and-the-seventh-window/es.vtt']],
} as const;

type Entry = {
  id: string;
  title: string;
  programType: string;
  notes: string;
  viewingPage: string;
  media: { url: string; container: string; bytes: number; durationSeconds: number; video: { width: number; height: number } };
  publicPoster: { url: string; width: number; height: number };
  captions: { language: string; format: string; url: string }[];
};

const escape = (s: string) => s.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]!));
const url = (p: string) => origin + '/' + p;
const positive = (v: number) => Number.isSafeInteger(v) && v > 0;

function item(t: Entry): string {
  const paths = entries[t.id as keyof typeof entries];
  if (!paths) throw new Error('Unexpected discovery title');
  const [page, video, poster, expression, captionPaths] = paths;
  const m = t.media;
  const p = t.publicPoster;
  if (t.viewingPage !== url(page) || m.url !== url(video) || p.url !== url(poster) ||
      m.container !== 'MP4' || !positive(m.bytes) || !positive(Math.round(m.durationSeconds)) ||
      !positive(m.video.width) || !positive(m.video.height) || !positive(p.width) || !positive(p.height) ||
      t.captions.length !== captionPaths.length ||
      t.captions.some((c, i) => c.url !== url(captionPaths[i]) || c.format !== 'WebVTT' ||
         !['en','es'].includes(c.language) || !c.url.endsWith(c.language + '.vtt'))) {
    throw new Error('Unexpected public manifest metadata');
  }
  const captionNote = t.captions.length ? 'Linked public timed text: ' + t.captions.map(c => c.language.toUpperCase()).join(', ') + '. Track timing and syntax verified; no editorial or SDH certification asserted.' : 'No verified linked timed text.';
  return `    <item>
      <title>${escape(t.title)}</title>
      <link>${escape(t.viewingPage)}</link>
      <guid isPermaLink="true">${escape(t.viewingPage)}</guid>
      <description>${escape(t.programType + '. ' + t.notes + ' ' + captionNote + ' ' + notice)}</description>
      <media:content url="${escape(m.url)}" type="video/mp4" medium="video" expression="${expression}" fileSize="${m.bytes}" duration="${Math.round(m.durationSeconds)}" width="${m.video.width}" height="${m.video.height}">
        <media:thumbnail url="${escape(p.url)}" width="${p.width}" height="${p.height}" />
${t.captions.map(c => `        <media:subTitle type="text/vtt" lang="${c.language}" href="${escape(c.url)}" />`).join('\n')}
        <media:copyright url="${origin}/rights">All rights reserved. Prior written permission required for redistribution.</media:copyright>
        <media:restriction type="sharing" relationship="deny" />
      </media:content>
    </item>`;
}

export async function GET() {
  try {
    const source = JSON.parse(await readFile(join(process.cwd(), 'public', 'universe', 'screening-technical-manifest.json'), 'utf8')) as { schemaVersion: number; titles: Entry[] };
    if (source.schemaVersion !== 1 || !Array.isArray(source.titles)) throw new Error('Unexpected manifest');
    // Require one exact, reviewed public title per allowlisted path. Additional manifest records never publish implicitly.
    const selected = Object.keys(entries).map(id => {
      const matches = source.titles.filter(t => t.id === id);
      if (matches.length !== 1) throw new Error('Missing or duplicate title');
      return matches[0];
    });
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Lityfied Studio — Public screening discovery</title>
    <link>${origin}/universe/screening-slate.html</link>
    <atom:link href="${origin}/feed/mrss" rel="self" type="application/rss+xml" />
    <description>${escape(notice)}</description>
    <copyright>All rights reserved. Separate permission required.</copyright>
${selected.map(item).join('\n')}
  </channel>
</rss>
`;
    return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
  } catch {
    return new Response('Public screening discovery temporarily unavailable.\n', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
}
