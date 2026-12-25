import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {reviewedItems,build,render,inspectMp4,inspectJpeg,inspectVtt} from '../scripts/build-creative-reel.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const publicDir=process.env.CREATIVE_REEL_PUBLIC_DIR||path.join(root,'public');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const manifest=()=>JSON.parse(fs.readFileSync(path.join(publicDir,'studio-licensing/creative-reel/manifest.json'),'utf8'));
test('production showcase fails closed unless exact measured original videos, sound, posters, captions and generated page are present',()=>{
 const {items,html}=build(publicDir,{checkOnly:true});
 assert.ok(items.length===2||items.length===3);
 assert.equal((html.match(/<video controls playsinline preload="none"/g)||[]).length,items.length);
 assert.equal((html.match(/kind="captions" srclang="en" label="English">/g)||[]).length,items.length);
 assert.doesNotMatch(html,/<track[^>]*\bdefault\b/i);
 assert.equal((html.match(/Original studio demonstration · Not a client commission/g)||[]).length,items.length);
 for(const i of items){
  assert.ok(html.includes('/studio-licensing/creative-reel/'+i.id+'.mp4'));
  assert.ok(html.includes('/studio-licensing/creative-reel/'+i.id+'.jpg'));
  assert.ok(html.includes('/studio-licensing/creative-reel/'+i.id+'.vtt'));
 }
 assert.doesNotMatch(html,/<(?:script|iframe|form|object|embed|input)\b|\bautoplay\b|localStorage|sessionStorage|sendBeacon|trackers?|google-analytics|doubleclick|\/watch\/kids|\/family\/|glowville|lil-lit/i);
 assert.match(html,/Lityfied Studios × Lit Gnosis/);assert.match(html,/AWAKEN • PROTECT • EVOLVE/);
});
test('two verified entries render without filler; missing, duplicate, reordered or unverified entries cannot release',()=>{
 const base=manifest(),subset={schemaVersion:1,items:base.items.slice(0,2)},html=render(reviewedItems(publicDir,subset));
 assert.equal((html.match(/<video controls/g)||[]).length,2);
 for(const missing of ['forge-your-brand','gameplay-showcase','from-brief-to-deliverable'].filter(id=>!subset.items.some(i=>i.id===id)))assert.ok(!html.includes('id="'+missing+'"'),missing);
 assert.throws(()=>reviewedItems(publicDir,{schemaVersion:1,items:[]}),/two or three/);
 assert.throws(()=>reviewedItems(publicDir,{schemaVersion:1,items:base.items.slice(0,1)}),/two or three/);
 assert.throws(()=>reviewedItems(publicDir,{schemaVersion:1,items:[base.items[0],base.items[0]]}),/distinct/);
 assert.throws(()=>reviewedItems(publicDir,{schemaVersion:1,items:[base.items[1],base.items[0]]}),/fixed editorial order/);
 const gated=structuredClone(base);gated.items[0].rights.reviewed=false;
 assert.throws(()=>reviewedItems(publicDir,gated),/rights review/);
 const client=structuredClone(base);client.items[0].rights.clientCommission=true;
 assert.throws(()=>reviewedItems(publicDir,client),/rights review/);
});
test('metadata drift, malformed assets and captions fail validation',()=>{
 const bad=structuredClone(manifest());bad.items[0].media.video.sha256='0'.repeat(64);
 assert.throws(()=>reviewedItems(publicDir,bad),/hash or byte size/);
 const clock=structuredClone(manifest());clock.items[0].media.durationMs++;
 assert.throws(()=>reviewedItems(publicDir,clock),/actual bytes/);
 assert.throws(()=>inspectMp4(Buffer.from('not video')),/Creative reel:/);
 assert.throws(()=>inspectJpeg(Buffer.from('no image')),/Creative reel:/);
 assert.throws(()=>inspectVtt(Buffer.from('WEBVTT\n\n00:00:00.000 --> 00:00:12.000\nToo long'),5000),/outside movie clock/);
 assert.throws(()=>inspectVtt(Buffer.from('WEBVTT\n\nNOTE empty'),5000),/nonempty/);
 assert.equal(inspectVtt(Buffer.from('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nCaption\n'),5000).length,1);
});
test('route and direct HTML use exact later, stricter media CSP; prebuild and adult entry points require the real showcase',()=>{
 const cfg=read('next.config.ts'),general=cfg.indexOf("source: '/studio-licensing/:path*'"),exact=cfg.indexOf("...['/studio-licensing/creative-reel', '/studio-licensing/creative-reel.html']");
 assert.ok(general>=0&&exact>general);
 const section=cfg.slice(exact,cfg.indexOf("source: '/universe/hls/borrowed-door",exact));
 for(const value of ["default-src 'none'","script-src 'none'","style-src 'self'","img-src 'self'","media-src 'self'","connect-src 'none'","frame-ancestors 'none'","form-action 'none'","worker-src 'none'"])assert.ok(section.includes(value),value);
 assert.ok(cfg.includes("source: '/studio-licensing/creative-reel', destination: '/studio-licensing/creative-reel.html'"));
 assert.ok(JSON.parse(read('package.json')).scripts.prebuild.endsWith('node scripts/build-creative-reel.mjs --check'));
 for(const file of ['public/studio-licensing/index.html','public/commercial-studio.html'])assert.ok(read(file).includes('href="/studio-licensing/creative-reel"'));
 const {html}=build(publicDir,{checkOnly:true});
 for(const href of ['/watch','/arcade','/watch/studio','https://litgnosis.com/command-center','/commercial-studio.html#brief-builder','/studio-licensing/sponsor-one-sheet.pdf','/gaming'])assert.ok(html.includes('href="'+href+'"'),href);
 assert.match(html,/Hosted feature-length rendering or public uploads are not implied/);
 assert.match(html,/Licensed and credited interview programming/);
});
