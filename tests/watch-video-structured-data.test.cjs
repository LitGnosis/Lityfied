'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../public');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
function videoObjects(html){
 const found=[];
 const visit=value=>{
  if(Array.isArray(value)){value.forEach(visit);return;}
  if(!value||typeof value!=='object')return;
  const type=value['@type'];
  const videoType=t=>['VideoObject','https://schema.org/VideoObject','http://schema.org/VideoObject'].includes(t);
  if(videoType(type)||(Array.isArray(type)&&type.some(videoType)))found.push(value);
  Object.values(value).forEach(visit);
 };
 for(const block of html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){
  if(!block[1].includes('VideoObject'))continue;
  visit(JSON.parse(block[1]));
 }
 return found;
}
// Google requires the actual first publication datetime; insist on explicit UTC/offset,
// reject calendar rollover and date-only strings rather than silently guessing midnight.
function zonedPublicationTime(value){
 if(typeof value!=='string')return false;
 const m=value.match(/^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/);
 if(!m||!Number.isFinite(Date.parse(value)))return false;
 const [year,month,day]=m.slice(1,4).map(Number);
 if(year<100||month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate())return false;
 return !/^[+-]14:(?!00)/.test(m[4]);
}
function* walk(dir){
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name);
  if(entry.isDirectory())yield* walk(file);
  else if(entry.isFile()&&file.endsWith('.html'))yield file;
 }
}
test('withdrawn Programming teaser exposes no VideoObject while retaining visible truthful theater and external listing',()=>{
 const theater=read('universe/programming-theater/index.html');
 assert.deepEqual(videoObjects(theater),[]);
 assert.match(theater,/Development teaser withheld from streaming/);
 assert.match(theater,/href="https:\/\/www\.youtube\.com\/watch\?v=hW6QqFws2i4"/);
 assert.match(theater,/<meta property="og:url" content="https:\/\/lityfied\.com\/universe\/programming-theater\/index\.html">/);
 assert.doesNotMatch(read('video-sitemap.xml'),/programming-teaser|development-teaser/);
});
test('current external-only documentary and retired shorts never advertise VideoObject',()=>{
 const documentary=read('universe/who-taught-you-what-counts-as-normal.html');
 assert.match(documentary,/external source listing only/);
 assert.deepEqual(videoObjects(documentary),[]);
 assert.deepEqual(videoObjects(read('universe/shorts.html')),[]);
});
test('all public VideoObject markup requires a real timezone-bearing datetime format when reintroduced',()=>{
 for(const file of walk(root)){
  const objects=videoObjects(fs.readFileSync(file,'utf8'));
  for(const object of objects)assert.ok(zonedPublicationTime(object.uploadDate),relative(file)+': invalid or timezone-free uploadDate; verify real first publication or omit VideoObject');
 }
 function relative(f){return path.relative(root,f);}
 for(const invalid of [undefined,'2026-12-14','2026-12-14T15:00:17','2026-02-30T15:00:17Z','2026-12-14T25:00:17Z','2026-12-14T15:00:17+14:59','not a timestamp'])assert.equal(zonedPublicationTime(invalid),false);
 for(const valid of ['2026-12-14T15:00:17Z','2026-12-14T09:00:17-06:00','2026-12-14T15:00:17.123+00:00'])assert.equal(zonedPublicationTime(valid),true);
});
