import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {INTERVIEWS,LICENSE,getInterview,matchesExpectedMedia} from '../public/universe/mindset/catalog.mjs';
const root=new URL('../',import.meta.url);
const read=path=>fs.readFileSync(new URL(path,root),'utf8');
const html=read('public/universe/mindset.html'),config=read('next.config.ts'),player=read('public/universe/mindset/player.mjs');
test('twenty exact publisher-approved interview paths, true HD runtime, attribution and captions',()=>{
 assert.equal(INTERVIEWS.length,20);
 assert.equal(LICENSE,'https://creativecommons.org/licenses/by-sa/4.0/');
 assert.deepEqual(INTERVIEWS.map(x=>x.id),['donald-hoffman','john-list','pascale-fung','hans-clevers','miguel-nicolelis','yoshua-bengio','hani-hayajneh','susant-pattnaik','jennifer-chayes','carolina-cruz','erik-demaine','juan-maldacena','rick-tumlinson','martin-rees','trond-helge-torsvik','yuri-oganessian','segenet-kelemu','george-church','joanna-aizenberg','george-whitesides']);
 assert.deepEqual(INTERVIEWS.map(x=>x.duration),[2921.92,2940.72,2621.04,4040.48,4469.92,5458.36,5364.32,4796.68,5102.2,5235.88,3055.28,4386.36,4552.92,3897.44,3264.56,4003.32,3715.76,3614.56,4012.72,4084.92]);
 for(const x of INTERVIEWS){
  assert.equal(getInterview(x.id),x);
  assert.match(x.src,/^https:\/\/peertube\.beeldengeluid\.nl\/static\/webseed\/[a-f0-9-]{36}-1080\.mp4$/);
  assert.match(x.source,/^https:\/\/themindoftheuniverse\.org\/play\?id=[A-Z][a-z]+(?:_[A-Z][a-z]+)+$/);
  for(const value of [x.title,x.source,x.poster,x.id])assert.ok(html.includes(value),value);
  assert.ok(config.includes(x.src));
  const caption=read('public'+x.caption);
  assert.match(caption,/^WEBVTT\n\nNOTE Original VPRO (?:automatic source captions|source subtitles|English source captions)/);
  assert.ok(caption.includes('CC BY-SA 4.0')&&caption.includes(x.source));
  const times=[...caption.matchAll(/^(\d{2}):(\d\d):(\d\d)\.(\d{3}) --> (\d\d):(\d\d):(\d\d)\.(\d{3})$/gm)];
  assert.equal(times.length,{'donald-hoffman':466,'john-list':426,'pascale-fung':472,'hans-clevers':744,'miguel-nicolelis':808,'yoshua-bengio':919,'hani-hayajneh':774,'susant-pattnaik':795,'jennifer-chayes':723,'carolina-cruz':947,'erik-demaine':523,'juan-maldacena':764,'rick-tumlinson':660,'martin-rees':646,'trond-helge-torsvik':500,'yuri-oganessian':877,'segenet-kelemu':494,'george-church':621,'joanna-aizenberg':512,'george-whitesides':719}[x.id]);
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
 assert.equal(getInterview('hans-clevers').audioLanguage,'Dutch');
 assert.equal(getInterview('hans-clevers').captionKind,'subtitles');
 assert.equal(getInterview('pascale-fung').group,'mindset');
 assert.equal(getInterview('hans-clevers').group,'body');
 assert.match(html,/Physiology &amp; Body/);
 assert.match(html,/Dutch audio · English subtitles/);
 assert.match(read('public/universe/mindset/assets/pascale-fung.vtt'),/Speaker 1: How does the robot learn that\?\nSpeaker 2: So children have multiple sensor input, right\?/);
 assert.equal((html.match(/rel="license"/g)||[]).length,20);
 assert.equal((html.match(/No affiliation or endorsement/g)||[]).length,20);
});
test('reject non-HD, nonfinite, too-short or changed duration before acknowledging playback',()=>{
 for(const x of INTERVIEWS){
  assert.equal(matchesExpectedMedia(x,{duration:x.duration,width:1924,height:1080}),true);
  for(const meta of [{duration:600,width:1920,height:1080},{duration:NaN,width:1920,height:1080},{duration:x.duration,width:1920,height:480},{duration:x.duration+2,width:1920,height:1080},{duration:Infinity,width:1920,height:1080}])assert.equal(matchesExpectedMedia(x,meta),false);
 }
 assert.equal(matchesExpectedMedia(null,{}),false);
});
test('adult-only standalone route, exact CSP, click-to-load, no paid ad delivery or tracking',()=>{
 assert.match(config,/\{ source: '\/watch\/mindset', destination: '\/universe\/mindset\.html' \}/);
 const at=config.indexOf("['/watch/mindset','/universe/mindset.html']");
 assert.ok(at>=0);
 const csp=config.slice(at).match(/value: "([^"]+)"/)?.[1];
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

test('each adult interview has exactly one independent, first-party contextual book offer with local cover and explicit handoff',()=>{
 const expected=[['donald-hoffman','where','Where Illusions End and Illumination Begins'],['john-list','why','Why Being Poor Is Expensive']];
 assert.equal((html.match(/class="book-offer"/g)||[]).length,2);
 for(const [id,sku,title] of expected){
  const card=html.slice(html.indexOf('<article class="card" id="'+id+'">')).split('</article>')[0];
  assert.equal((card.match(/class="book-offer"/g)||[]).length,1);
  assert.ok(card.includes('https://litgnosis.com/books/checkout?locale=en&amp;sku='+sku+'-hc'));
  assert.ok(card.includes('aria-label="Shop '+title+' at Lit Gnosis"'));
  assert.ok(card.includes('rel="noreferrer"')&&card.includes('LIT GNOSIS · BOOK OFFER'));
  assert.ok(card.includes('Independent offer; no VPRO or interviewee endorsement.'));
  const path='public/universe/mindset/assets/lit-gnosis-'+sku+'-cover.webp';
  const asset=fs.readFileSync(new URL(path,root));assert.equal(asset.subarray(0,4).toString(),'RIFF');assert.equal(asset.subarray(8,12).toString(),'WEBP');assert.ok(asset.length<30000);
  assert.ok(card.includes(path.slice('public'.length)));
  assert.ok(card.indexOf('class="book-offer"')>card.indexOf('class="credit"'));
 }
 assert.doesNotMatch(html,/utm_|affiliate=|study.guide available|without an account or ads/i);
 const css=read('public/universe/mindset/style.css');
 assert.match(css,/\.book-offer\{grid-column:1\/-1/);
 assert.doesNotMatch(css.slice(css.indexOf('/* One visibly separate')),/position\s*:\s*(?:fixed|absolute|sticky)|z-index/i);
});
