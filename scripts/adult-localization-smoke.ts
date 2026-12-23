import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { isAdultHomeLocale, renderLocalizedHome } from '../lib/localized-home';
import { storyCopy } from '../src/data/translations';

const origin = 'https://lityfied.com';
const pages = [
  ['en', '', 'en_US'], ['es', 'es', 'es_ES'], ['pt-BR', 'pt', 'pt_BR'], ['fr', 'fr', 'fr_FR'],
  ['hi', 'hi', 'hi_IN'], ['ja', 'ja', 'ja_JP'], ['ar', 'ar', 'ar_SA'], ['de', 'de', 'de_DE'],
  ['ko', 'ko', 'ko_KR'], ['id', 'id', 'id_ID'],
];
const root = readFileSync('public/index.html', 'utf8');
const sitemap = readFileSync('public/sitemap.xml', 'utf8');
const proxy = readFileSync('proxy.ts', 'utf8');
const config = readFileSync('next.config.ts', 'utf8');
const preference = readFileSync('public/universe/adult-home-language.js', 'utf8');
const family = readFileSync('public/universe/glowville-lanterns.html', 'utf8');
const home = (slug: string) => '/' + slug;
const codex = (slug: string) => slug ? '/' + slug + '/continuum' : '/universe/continuum.html';
const count = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].length;

for (const [lang, slug, social] of pages) {
  assert.ok(slug === '' || isAdultHomeLocale(slug));
  const route = slug && isAdultHomeLocale(slug) ? renderLocalizedHome(root, slug) : root;
  const lore = readFileSync('public/universe/continuum' + (slug ? '-' + slug : '') + '.html','utf8');
  for (const [html, path, cluster] of [[route, home(slug), home],[lore,codex(slug),codex]] as const) {
    assert.ok(html.includes('<html lang="' + lang + '"' + (lang === 'ar' ? ' dir="rtl"' : '')));
    assert.ok(html.includes('rel="canonical" href="' + origin + path + '"'));
    assert.ok(html.includes('property="og:url" content="' + origin + path + '"'));
    assert.ok(html.includes('property="og:locale" content="' + social + '"'));
    assert.equal(count(html, /rel="alternate" hreflang="/g),11);
    assert.equal(count(html, /aria-current="page"/g),1);
    for (const [alternate, alternateSlug] of pages) assert.ok(html.includes('hreflang="' + alternate + '" href="' + origin + cluster(alternateSlug) + '"'));
    const xmlEntry = sitemap.matchAll(/<url><loc>([^<]*)<\/loc>(.*?)<\/url>/gs);
    const row = [...xmlEntry].find(match => match[1] === origin + path);
    assert.ok(row, path);
    assert.equal(count(row[2], /<xhtml:link /g),11);
    assert.ok(proxy.includes('"' + path + '"'), path);
  }
  if (slug && isAdultHomeLocale(slug)) {
    for (const key of ['shop','more','development','slate','partner','hire','license','sampleTitle','watchShort','watchDoc','playGames','showreel','reelScope']) {
      const pattern = new RegExp('data-home-copy="' + key + '">([^<]+)<');
      assert.ok(pattern.test(route));
      assert.notEqual(route.match(pattern)?.[1], root.match(pattern)?.[1], 'untranslated homepage label: ' + slug + '/' + key);
    }
    assert.ok(route.includes('href="' + codex(slug) + '"'));
    assert.ok(config.includes("source: '" + codex(slug) + "'"));
    for (const key of ['programming', 'illusion', 'glowville'] as const) assert.ok(route.includes(storyCopy[slug][key]));
  }
}
assert.equal(isAdultHomeLocale('constructor'), false);
assert.equal(isAdultHomeLocale('eng'), false);
assert.ok(!family.includes('/universe/adult-home-language.js'));
assert.ok(!family.includes('/universe/studio-front/premium-home.css'));
assert.ok(root.includes('href="/rights" data-home-copy="license"'));
assert.ok(root.includes('href="/commercial-studio.html" data-home-copy="hire"'));
assert.ok(root.includes('href="/watch"'));
assert.ok(root.includes('An independent entertainment studio creating original films, animation, games, books and interactive experiences from the Lit Gnosis Universe.'));
for (const [,slug] of pages) {
  const html = slug && isAdultHomeLocale(slug) ? renderLocalizedHome(root, slug) : root;
  const menu = html.match(/<nav aria-label="Main navigation">([\s\S]*?)<\/nav>/)?.[1] || '';
  assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map(m=>m[1]), ['/watch','/play','/books','/creator-lab/landing.html','/shop','/deals']);
  assert.ok(html.indexOf('id="partner-showreel-title"') < html.indexOf('id="home-development"'));
  assert.ok(html.indexOf('id="home-development"') < html.indexOf('data-open-screening'));
}
assert.ok(root.includes('href="/universe/tv.html?title=borrowed-door#lityfied-tv"'));
const store = new Map<string,string>();
let handler: { (event: unknown): void } | undefined;
const nodes = [{ getAttribute: () => '/de', dataset: {} as Record<string,string> }];
const context = {
  location: { pathname: '/' },
  document: { querySelector: () => ({ addEventListener: (_name: string, cb: (event: unknown) => void) => handler = cb, querySelectorAll: () => nodes}) },
  localStorage: { getItem: (k: string) => store.get(k), setItem: (k: string, v: string) => store.set(k,v) },
};
vm.runInNewContext(preference, context);
assert.ok(handler);
handler({ target: { closest: () => ({ getAttribute: () => '/de' }) } });
assert.equal(store.get('lityfied:adult-home-language'),'/de');
vm.runInNewContext(preference, context);
assert.equal(nodes[0].dataset.preferred,'true');
const familyContext = { ...context, location: { pathname: '/universe/glowville-lanterns.html' }, document: { querySelector: () => { throw new Error('family DOM accessed'); } }, localStorage: { getItem: () => { throw new Error('family storage accessed'); } } };
vm.runInNewContext(preference, familyContext);
console.log('10 adult home pages and 10 Codex pages verified; locale links, Arabic RTL, switcher preference and family boundary passed.');
