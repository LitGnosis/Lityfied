import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {INTERVIEWS,LICENSE,getInterview,matchesExpectedMedia} from '../public/universe/mindset/catalog.mjs';
const root=new URL('../',import.meta.url);
const read=path=>fs.readFileSync(new URL(path,root),'utf8');
const html=read('public/universe/mindset.html'),config=read('next.config.ts'),player=read('public/universe/mindset/player.mjs');
test('two exact publisher-approved interview paths, true HD runtime, attribution and captions',()=>{
 assert.equal(INTERVIEWS.length,2);
 assert.equal(LICENSE,'https://creativecommons.org/licenses/by-sa/4.0/');
 assert.deepEqual(INTERVIEWS.map(x=>x.id),['donald-hoffman','john-list']);
 assert.deepEqual(INTERVIEWS.map(x=>x.duration),[2921.92,2940.72]);
 for(const x of INTERVIEWS){
  assert.equal(getInterview(x.id),x);
  assert.match(x.src,/^https:\/\/peertube\.beeldengeluid\.nl\/static\/webseed\/[a-f0-9-]{36}-1080\.mp4$/);
  assert.match(x.source,/^https:\/\/themindoftheuniverse\.org\/play\?id=[A-Z][a-z]+_[A-Z][a-z]+$/);
  for(const value of [x.title,x.source,x.poster,x.id])assert.ok(html.includes(value),value);
  assert.ok(config.includes(x.src));
  const caption=read('public'+x.caption);
  assert.ok(caption.startsWith('WEBVTT\n\nNOTE Original VPRO automatic source captions'));
  assert.ok(caption.includes('CC BY-SA 4.0')&&caption.includes(x.source));
  const times=[...caption.matchAll(/^(\d{2}):(\d\d):(\d\d)\.(\d{3}) --> (\d\d):(\d\d):(\d\d)\.(\d{3})$/gm)];
  assert.ok(times.length>400&&times.length<1000);
  const sec=(a,b,c,d)=>+a*3600+b*60+ +c+d/1000;
  let last=-1;
  for(const [,a,b,c,d,e,f,g,h] of times){
   const start=sec(a,b,c,d),end=sec(e,f,g,h);
   assert.ok(start>=last&&end>start&&end<=x.duration+.25,JSON.stringify([start,end,x.duration]));
   last=start;
  }
  const svg=read('public'+x.poster);assert.match(svg,/viewBox="0 0 300 450"/);assert.doesNotMatch(svg,/<image|href=|<script/i);
 }
 assert.equal(getInterview('not-reviewed'),null);
 assert.equal((html.match(/rel="license"/g)||[]).length,2);
 assert.equal((html.match(/No affiliation or endorsement/g)||[]).length,2);
});
test('reject non-HD, nonfinite, too-short or changed duration before acknowledging playback',()=>{
 for(const x of INTERVIEWS){
  assert.equal(matchesExpectedMedia(x,{duration:x.duration,width:1924,height:1080}),true);
  for(const meta of [{duration:600,width:1920,height:1080},{duration:NaN,width:1920,height:1080},{duration:x.duration,width:1920,height:480},{duration:x.duration+2,width:1920,height:1080},{duration:Infinity,width:1920,height:1080}])assert.equal(matchesExpectedMedia(x,meta),false);
 }
 assert.equal(matchesExpectedMedia(null,{}),false);
});
test('adult-only standalone route, exact CSP, click-to-load, no advertising or tracking',()=>{
 assert.match(config,/\{ source: '\/watch\/mindset', destination: '\/universe\/mindset\.html' \}/);
 const at=config.indexOf("['/watch/mindset','/universe/mindset.html']");
 assert.ok(at>=0);
 const csp=config.slice(at,at+1500).match(/value: "([^"]+)"/)?.[1];
 assert.ok(csp);
 for(const rule of ["default-src 'none'","connect-src 'none'","worker-src 'none'","frame-ancestors 'none'","base-uri 'none'"])assert.ok(csp.includes(rule));
 assert.deepEqual(csp.match(/media-src ([^;]+);/)[1].split(' '),["'self'",...INTERVIEWS.map(x=>x.src)]);
 assert.match(html,/<link rel="canonical" href="https:\/\/lityfied\.com\/watch\/mindset">/);
 assert.doesNotMatch(html.replace('<link rel="canonical" href="https://lityfied.com/watch/mindset">',''),/<video|<iframe|<audio|<script[^>]+https?:|<(?:img|script|link)\b[^>]*(?:src|href)="https?:/);
 assert.doesNotMatch(player,/\b(?:fetch|sendBeacon|localStorage|sessionStorage|indexedDB|WebSocket|XMLHttpRequest)\b|document\.cookie|\.innerHTML|vast|advertise|stripe/i);
 assert.match(player,/new Set\(\['\/watch\/mindset','\/universe\/mindset\.html'\]\)/);
 assert.match(player,/video\.crossOrigin='anonymous'/);
 assert.match(player,/video\.src=item\.src/);
 const families=['public/family/','public/universe/glowville-lanterns/','public/universe/glowville-lanterns.html','public/universe/glowville-game.html','public/universe/lil-lit.html'];
 const paths=f=>{const u=new URL(f,root);return fs.statSync(u).isDirectory()?fs.readdirSync(u,{recursive:true}).filter(x=>/\.(html|js|mjs|css)$/.test(x)).map(x=>f+x):[f];};
 for(const p of families.flatMap(paths))assert.doesNotMatch(read(p),/watch\/mindset|universe\/mindset|peertube\.beeldengeluid\.nl/i,p);
});
