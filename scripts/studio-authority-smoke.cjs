'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const get=name=>fs.readFileSync(path.join(__dirname,'../',name),'utf8');
const domain='https://lityfied.com';
const publicPath='/universe/passport.html';
const passport=get('public'+publicPath),theater=get('public/universe/programming-theater/index.html'),home=get('public/index.html');
const index=get('public/sitemap.xml'),proxy=get('proxy.ts');
assert.match(home,/DEVELOPMENT SHOWCASE \/ 01 · THE PROGRAMMING/);
assert.match(home,/28-SECOND DEVELOPMENT TEASER/);
assert.match(home,/A concept preview, not a finished film/);
assert.match(home,/data-open-screening href="\/universe\/tv\.html#studio-title"/);
assert.match(theater,/<meta property="og:url" content="https:\/\/lityfied\.com\/universe\/programming-theater\/index\.html">/);
// The withdrawn teaser is not a watchable video; never add a fake publication timestamp.
assert.doesNotMatch(theater,/id="programming-video"|VideoObject/);
assert.match(theater,/Development teaser withheld from streaming/);
assert.match(passport,/<h1>Architect Passport<\/h1>/);
assert.match(passport,/Your progress stays on this browser/);
assert.match(passport,/Self-reported dates do not establish paid membership or official tenure/);
assert.ok(passport.includes('<link rel="canonical" href="'+domain+publicPath+'">'));
assert.ok(passport.includes('<meta property="og:url" content="'+domain+publicPath+'">'));
const page=JSON.parse(passport.match(/id="passport-page-schema">([^<]+)<\/script>/)[1]);
assert.equal(page['@type'],'WebPage');assert.equal(page.url,domain+publicPath);
const all=[...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
assert.equal(new Set(all).size,all.length,'duplicate canonical sitemap paths');
assert.ok(all.includes(page.url));assert.ok(proxy.includes('"'+publicPath+'"'));
assert.doesNotMatch(index,/studio-editor|glowville-lanterns\.html|sovereign-artifact-preview/);
const langs=[['en',''],['es','-es'],['pt-BR','-pt-br']].map(([lang,suffix])=>[lang,'/universe/lantern-signal'+suffix+'.html']);
for(const [,url] of langs){
 const game=get('public'+url);
 const entry=index.split('<loc>'+domain+url+'</loc>')[1]?.split('</url>')[0];
 assert.ok(entry&&proxy.includes('"'+url+'"'),url);
 assert.ok(game.includes('rel="canonical" href="'+domain+url+'"'),url+' canonical');
 for(const [lang,other] of langs)assert.ok(entry.includes('hreflang="'+lang+'" href="'+domain+other+'"'),url+' alternate '+lang);
}
assert.match(proxy,/LITYFIED_LOCAL_SCENE_EDITOR !== "true" \|\| !loopback \|\| !readonly/);
console.log('Studio authority: truthful teaser badge, public device-local Passport metadata, three reciprocal Lantern Signal game URLs, and unchanged editor/family exclusions.');
