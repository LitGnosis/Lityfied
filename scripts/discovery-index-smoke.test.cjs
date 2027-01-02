const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const allowed=new Set([
  "https://litgnosis.com/",
  "https://litgnosis.com/daily-principles",
  "https://litgnosis.com/quest",
  "https://litgnosis.com/joey-sosa",
  "https://litgnosis.com/joey-sosa-es.html",
  "https://litgnosis.com/joey-sosa-pt.html",
  "https://lityfied.com/founder",
  "https://lityfied.com/founder#press-portraits",
  "https://lityfied.com/guild",
  "https://lityfied.com/invest",
  "https://lityfied.com/joey-sosa",
  "https://lityfied.com/lil-lit",
  "https://lityfied.com/rights",
  "https://www.pyrrhicpress.org/author-spotlight/beyond-the-pages-author-interview-series/3491086_beyond-the-pages-a-conversation-with-joey-sosa",
  "https://www.wikidata.org/wiki/Q142616517",
  "https://www.wikidata.org/wiki/Q142616946",
  "https://lityfied.com/",
  "https://lityfied.com/academy",
  "https://lityfied.com/architect-ai.html",
  "https://lityfied.com/community",
  "https://lityfied.com/events",
  "https://lityfied.com/glowville-game.html",
  "https://lityfied.com/licensing",
  "https://lityfied.com/llms-full.txt",
  "https://lityfied.com/schema.json",
  "https://lityfied.com/sitemap.xml",
  "https://lityfied.com/universe/arcade.html",
  "https://lityfied.com/universe/archetype-wars.html",
  "https://lityfied.com/universe/atlas.html",
  "https://lityfied.com/universe/continuum.html",
  "https://lityfied.com/universe/lantern-signal-es.html",
  "https://lityfied.com/universe/lantern-signal-pt-br.html",
  "https://lityfied.com/universe/museum-of-illusions.html",
  "https://lityfied.com/universe/studio.html",
  "https://lityfied.com/universe/tv.html",
  "https://lityfied.com/watch/live",
  "https://lityfied.com/watch/tv",
  "https://lityfied.com/watch",
  "https://lityfied.com/watch/open-catalog",
  "https://lityfied.com/watch/mindset",
  "https://lityfied.com/watch/advertise",
  "https://lityfied.com/watch/independent",
  "https://lityfied.com/watch/originals",
  "https://lityfied.com/wholesale"
]);
test('LLM resource indexes are limited to the public canonical allowlist',()=>{
 for(const file of ['llms.txt','llms-full.txt']){
  const text=fs.readFileSync(path.join(root,'public',file),'utf8');
  const urls=[...text.matchAll(/\]\(([^)]+)\)/g)].map(m=>m[1]);
  assert.equal(new Set(urls).size,urls.length);
  assert.ok(urls.length>=10);
  for(const url of urls)assert.ok(allowed.has(url),url);
  assert.doesNotMatch(text,/omnipotence/i);
 }
});
test('root schema is an alias to the existing valid graph, not a divergent copy',()=>{
 const config=fs.readFileSync(path.join(root,'next.config.ts'),'utf8');
 assert.match(config,/{ source: '\/schema\.json', destination: '\/universe\/entity-schema\.jsonld' }/);
 assert.equal(fs.existsSync(path.join(root,'public/schema.json')),false);
 const g=JSON.parse(fs.readFileSync(path.join(root,'public/universe/entity-schema.jsonld'),'utf8'))['@graph'];
 assert.equal(new Set(g.map(n=>n['@id'])).size,g.length);
 assert.ok(g.some(n=>n['@id']==='https://lityfied.com/#organization'));
});

test('legacy Creator Lab public URL points to the official public landing, not the account',()=>{
 const get=p=>fs.readFileSync(path.join(root,p),'utf8');
 assert.match(get('next.config.ts'),/{ source: '\/universe\/creator-lab\.html', destination: '\/creator-lab\/landing\.html', permanent: true }/);
 assert.match(get('public/index.html'),/<a\b[^>]*href="\/creator-lab\/landing\.html"[^>]*>[^<]*Creator Lab[^<]*<\/a>/);
 assert.match(get('public/creator-lab/landing.html'),/<title>Lityfied/);
});
