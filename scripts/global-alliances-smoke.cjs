'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const langs=["en","es","pt","fr","hi","ja","ar","de","ko","id"];
const route=l=>l==='en'?'/global':'/'+l+'/global';

const sitemap=fs.readFileSync(path.join(__dirname,'..','public','sitemap.xml'),'utf8');
for(const l of langs){
 const html=fs.readFileSync(path.join(__dirname,'..','public/universe','global-'+l+'.html'),'utf8');
 assert.ok(html.includes('<html lang="'+l+'"'+(l==='ar'?' dir="rtl"':'')+'>'));
 assert.equal((html.match(/hreflang="[^"]+" href="\/[^"]*"/g)||[]).length,10);
 assert.ok(html.includes('rel="canonical" href="https://lityfied.com'+route(l)+'"'));
 for(const tr of [...langs,'x-default']){const h='hreflang="'+tr+'" href="https://lityfied.com'+route(tr==='x-default'?'en':tr)+'"';assert.ok(html.includes(h));assert.ok(sitemap.includes(h));}
 for(const k of ['region','track','brief','mail','copy','status'])assert.ok(html.includes('id="'+k+'"'));
 assert.equal((html.match(/data-region=/g)||[]).length,4);
 assert.ok(html.includes('mailto:LitGnosisLLC@gmail.com?subject='));
 assert.ok(!html.includes('<form'));
}
console.log('Global alliances localization checks passed.');
