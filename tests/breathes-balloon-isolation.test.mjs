import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import test from 'node:test';
const dir=new URL('../public/family/breathes-balloon-adventure/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir),'utf8');
test('family game uses only its four route-local assets and no forms or adult links',()=>{
 const html=read('index.html');
 assert.deepEqual(readdirSync(dir).sort(),['balloon.css','balloon.js','balloon.svg','index.html']);
 assert.deepEqual([...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(x=>x[1]).sort(),['balloon.css','balloon.js','balloon.svg']);
 assert.doesNotMatch(html,/<(?:a|input|form|textarea|video|iframe)\b/i);
});
test('family JavaScript is pinned and cannot request, register or store',()=>{
 const src=read('balloon.js');
 const hash=createHash('sha256').update(src).digest('base64');
 assert.ok(read('index.html').includes('integrity="sha256-'+hash+'"'));
 const cfg=readFileSync(new URL('../next.config.ts',import.meta.url),'utf8');
 const family=cfg.split("source: '/family/breathes-balloon-adventure/:path*'")[1]?.split('    ] },')[0];
 assert.ok(family?.includes("script-src 'sha256-"+hash+"'"));
 for(const rule of ["connect-src 'none'","worker-src 'none'","frame-ancestors 'none'","form-action 'none'","value: 'no-store'"])assert.ok(family?.includes(rule));
 assert.doesNotMatch(src,/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|caches|cookie|serviceWorker)\b/);
 assert.doesNotMatch(read('balloon.css'),/url\(|@import|https?:/);
});
