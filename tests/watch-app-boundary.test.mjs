import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const exists=f=>fs.existsSync(path.join(root,f));
const all=(dir)=>fs.readdirSync(path.join(root,dir),{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).map(x=>path.relative(root,path.join(x.parentPath??x.path,x.name)).replaceAll('\\','/'));
const family=[...all('public/family'),...all('public/universe/glowville-lanterns'),'public/universe/glowville-lanterns.html','public/universe/glowville-game.html','public/universe/lil-lit.html'].filter(f=>/\.(html|js|mjs|css)$/.test(f));
const watchApp='public/universe/watch-app';
const ids=['watch-app-shell','watch-app-hero','watch-app-rails','watch-app-live','watch-app-theater'];
const forbiddenFamily=/watch-app(?:\/|-)|watch-promo(?:s|[.\-])|watch-house-offers|\/watch\/advertise|watch-phone-links|sponsor-campaign|\/adult\/(?:account|api|leaderboard)|\/api\/(?:checkout|webhooks|watch-party|watch\/live\/guide)|google-analytics|googletagmanager|doubleclick|stripe\.com|\b(?:localStorage|sessionStorage|indexedDB|XMLHttpRequest|WebSocket|sendBeacon)\b|document\.cookie|\bfetch\s*\(/i;
test('all standalone family HTML, scripts and styles remain separate from adult Watch app, offers, accounts, network and tracking',()=>{
 assert.ok(family.length>=25,'Family inventory must not silently shrink.');
 for(const f of family){const text=read(f);assert.doesNotMatch(text,forbiddenFamily,f);assert.doesNotMatch(text,/<input\b[^>]*\btype=["'](?:email|password|tel)["']|<iframe\b|<script\b[^>]*\bsrc=["'](?:https?:)?\/\//i,f);}
 const config=read('next.config.ts');assert.match(config,/source:\s*'\/watch\/kids',\s*destination:\s*'\/universe\/glowville-lanterns\.html'/);
 for(const route of ['/watch/kids','/universe/glowville-lanterns.html']){const pos=config.indexOf("source: '"+route+"', headers:");assert.ok(pos>=0,route);const section=config.slice(pos,pos+1200);for(const directive of ["default-src 'none'","connect-src 'none'","worker-src 'none'","object-src 'none'","base-uri 'none'","form-action 'none'","frame-ancestors 'none'",'camera=(), microphone=(), geolocation=(), payment=()','no-store','no-referrer'])assert.ok(section.includes(directive),`${route}: ${directive}`);}
});
test('hosted account and ranking gates remain fail-closed; existing adult Watch allows only reviewed playback and same-origin connects',()=>{
 const proxy=read('proxy.ts');assert.match(proxy,/accountPage && process\.env\.ENABLE_LITYFIED_ADULT_ACCOUNTS !== "true"/);assert.match(proxy,/leaderboardPage && \(process\.env\.ENABLE_LITYFIED_ADULT_ACCOUNTS !== "true" \|\| process\.env\.ENABLE_LITYFIED_LEADERBOARDS !== "true"\)/);assert.match(proxy,/status:\s*404,headers:\{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"\}/);
 const config=read('next.config.ts'),at=config.indexOf("['/watch','/universe/tv.html']");assert.ok(at>=0);const block=config.slice(at,at+1200);for(const expected of ["default-src 'none'","script-src 'self'","media-src 'self' blob: https://litgnosis.com","connect-src 'self'","worker-src 'none'","object-src 'none'","form-action 'none'","frame-ancestors 'none'",'no-referrer','camera=(), microphone=(), geolocation=(), payment=()'])assert.ok(block.includes(expected),expected);assert.doesNotMatch(block,/script-src[^;]*unsafe-inline|unsafe-eval|connect-src[^;]*\*/);
});
test('native Watch app mounts and assets are present together only in adult tv.html, with no unsafe network or executable markup',()=>{
 const adult=read('public/universe/tv.html');const hasApp=exists(watchApp);const requireApp=process.env.EXPECT_WATCH_APP==='1';
 // Both the earlier production checkpoint and combined new release are valid inputs; CI for the new release sets EXPECT_WATCH_APP=1.
 if(!hasApp){assert.equal(requireApp,false,'Expected native Watch app source files.');for(const id of ids)assert.ok(!adult.includes(`id="${id}"`),'Partial native Watch mount');return;}
 for(const f of all('public').filter(f=>f.endsWith('.html')&&f!=='public/universe/tv.html')){const html=read(f);assert.doesNotMatch(html,/\b(?:src|href)=["'](?:\/universe\/)?watch-app\//,`${f}: native Watch asset loaded outside adult Watch`);for(const id of ids)assert.ok(!html.includes(`id="${id}"`),`${f}: misplaced native Watch mount`);}
 for(const id of ids)assert.equal((adult.match(new RegExp(`id=["']${id}["']`,'g'))||[]).length,1,id);
 const files=all(watchApp);const scripts=files.filter(f=>/\.(mjs|js)$/.test(f));assert.ok(scripts.length>=4,'Native Watch app requires actual modules.');
 for(const f of scripts){const s=read(f);assert.doesNotMatch(s,/\b(?:sk_live_|sk_test_|whsec_|AIza[0-9A-Za-z_-]{30}|hf_[0-9A-Za-z]{24}|gsk_[0-9A-Za-z]{24})|(?:api[_-]?key|secret[_-]?key|access[_-]?token)\s*[:=]\s*["'][^"']{12,}["']/i,`${f}: possible credential literal`);assert.doesNotMatch(s,/\b(?:eval|Function)\s*\(|\.innerHTML\s*=|\.outerHTML\s*=|\.insertAdjacentHTML\s*\(|document\.write\s*\(|document\.cookie|\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon|serviceWorker|indexedDB)\b|credentials\s*:\s*["']include["']|method\s*:\s*["'](?:POST|PUT|PATCH|DELETE)["']/i,`${f}: unsafe active surface`);
  const fetchCalls=[...s.matchAll(/\bfetch\s*\(\s*([^,\n)]+)/g)].map(m=>m[1].trim());for(const arg of fetchCalls)assert.match(arg,f.endsWith('/account-access.mjs')?/^["']\/adult\/api\/account\/status["']$/:/^["']\/api\/watch\/live\/guide["']$/,`${f}: unexpected fetch URL`);
  if(fetchCalls.length){assert.match(s,/method:\s*['"]GET['"]/);assert.match(s,/credentials:\s*['"]omit['"]/);assert.match(s,/redirect:\s*['"]error['"]/);}
  const withoutApproved=s.replace(f.endsWith('/account-access.mjs')?'/adult/api/account/status':f.endsWith('/shell.mjs')?'/adult/account/index.html':'__no_exceptions__','');
  assert.doesNotMatch(withoutApproved,/\/adult\/(?:account|api|leaderboard)|\/api\/(?:checkout|webhooks|fulfillment|watch-party)|["']https?:\/\/[^"']*stripe\.com/i,`${f}: hosted account/payment endpoint`);
 }
 for(const f of files.filter(f=>f.endsWith('.css')))assert.doesNotMatch(read(f),/@import\s+(?:url\()?['"]?(?:https?:)?\/\/|url\(\s*['"]?(?:https?:)?\/\//i,f);
});
