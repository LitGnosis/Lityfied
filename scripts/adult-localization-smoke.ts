import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { isAdultHomeLocale, renderLocalizedHome } from '../lib/localized-home';
import { storyCopy } from '../src/data/translations';
import { streamKeys, streamHomeCopy } from '../src/data/stream-home-copy';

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
  const locale = slug && isAdultHomeLocale(slug) ? slug : 'en';
  const expected=streamHomeCopy(locale), esc=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  for(const key of streamKeys){
    const marked=[...route.matchAll(new RegExp('data-stream-copy="'+key+'">([^<]*)<','g'))];
    const aria=[...route.matchAll(new RegExp('aria-label="([^"]*)" data-stream-aria="'+key+'"','g'))];
    assert.ok(marked.length+aria.length,locale+'/'+key);
    for(const m of [...marked,...aria])assert.equal(m[1],esc(expected[key]),locale+'/'+key);
  }
  if (slug && isAdultHomeLocale(slug)) {
    for (const key of ['create','read','shop','businessNav','hire','samples','sampleTitle','tagline','showreel']) {
      const pattern = new RegExp('data-home-copy="' + key + '">([^<]+)<');
      assert.ok(pattern.test(route));
      assert.notEqual(route.match(pattern)?.[1], root.match(pattern)?.[1], 'untranslated homepage label: ' + slug + '/' + key);
    }
    assert.ok(config.includes("source: '" + codex(slug) + "'"));
  }
  assert.ok(route.includes('data-story-copy="programming">'+esc(storyCopy[locale].programming)));
  for(const title of ['The Programming','The Borrowed Door','Vespera and the Seventh Window'])assert.ok(route.includes('<h3 lang="en">'+title+'</h3>'));

}
assert.equal(isAdultHomeLocale('constructor'), false);
assert.equal(isAdultHomeLocale('eng'), false);
assert.ok(!family.includes('/universe/adult-home-language.js'));
assert.ok(!family.includes('/universe/studio-front/premium-home.css'));
assert.ok(root.includes('href="/deals" data-home-copy="businessNav"'));
assert.ok(root.includes('href="/commercial-studio.html" data-home-copy="hire"'));
assert.ok(root.includes('href="/watch"'));
assert.ok(root.includes('An independent entertainment studio creating original films, animation, games, books and interactive experiences from the Lit Gnosis Universe.'));
for (const [,slug] of pages) {
  const html = slug && isAdultHomeLocale(slug) ? renderLocalizedHome(root, slug) : root;
  const menu = html.match(/<nav[^>]*data-stream-aria="primaryNav"[^>]*>([\s\S]*?)<\/nav>/)?.[1] || '';
  assert.deepEqual([...menu.matchAll(/href="([^"]+)"/g)].map(m=>m[1]), ['/watch','/listen','/play','/ai-studio','/books','/shop','/deals']);
  assert.ok(html.indexOf('id="hero-title"') < html.indexOf('id="selected-title"'));
  assert.ok(html.indexOf('id="selected-title"') < html.indexOf('id="studio-preview-title"'));
}
assert.ok(root.includes('href="/universe/watch-borrowed-door.html"'));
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
console.log('10 adult home pages and 10 Codex pages verified; current translated cards and controls, Arabic RTL, legacy preference helper isolation and family boundary passed.');
