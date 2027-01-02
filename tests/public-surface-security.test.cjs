'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm');
const next=require('../next.config.ts').default;
const canonicalRoutes=['/watch/live','/watch/tv','/watch/open-catalog','/watch/advertise','/watch/mindset','/watch/independent','/watch/originals'];
const privateRoutes=['/watch/studio','/watch/creators','/corporate/sponsor-campaign.html','/universe/creator-review.html'];
const read=path=>fs.readFileSync(path,'utf8');
const hash=source=>"'sha256-"+crypto.createHash('sha256').update(source).digest('base64')+"'";
const proxy=vm.runInNewContext(read('proxy.ts').replace(/^import .*\r?\n/,'').replaceAll('request: NextRequest','request').replaceAll('export ','')+'\nproxy',{
 NextResponse:{next:()=>({status:200,headers:new Headers()}),json:(_body,{status,headers})=>({status,headers:new Headers(headers)})},
 process:{env:{RAILWAY_MIGRATION_READONLY:'true'}}
});
function gate(path,host='lityfied.com',search='',method='GET'){return proxy({method,headers:new Headers({host}),nextUrl:{pathname:path,search}});}
const exact=async route=>{const all=await next.headers();const item=all.find(h=>h.source===route);assert.ok(item,route);return Object.fromEntries(item.headers.map(x=>[x.key.toLowerCase(),x.value]));};
test('public watch canonical pages are indexed and discovered; aliases and private planning are not',()=>{
 const xml=read('public/sitemap.xml'),llms=[read('public/llms.txt'),read('public/llms-full.txt')];
 for(const [route,file] of canonicalRoutes.map((r,i)=>[r,['live-guide','tv-mode','open-catalog','watch-advertise','mindset','independent-creators','lit-gnosis-originals'][i]])){
  assert.ok(xml.includes('<loc>https://lityfied.com'+route+'</loc>'));
  assert.match(read('public/universe/'+file+'.html'),new RegExp('rel="canonical" href="https://lityfied.com'+route+'"'));
  for(const doc of llms)assert.ok(doc.includes('](https://lityfied.com'+route+')'));
  assert.equal(gate(route).headers.get('x-robots-tag'),null);
  assert.equal(gate(route,'lityfied.com','','HEAD').headers.get('x-robots-tag'),null);
  assert.equal(gate(route,'lityfied.com','?preview=1').headers.get('x-robots-tag'),'noindex, nofollow');
  assert.equal(gate(route,'lityfied-web-render.onrender.com').headers.get('x-robots-tag'),'noindex, nofollow');
  assert.equal(gate('/universe/'+file+'.html').headers.get('x-robots-tag'),'noindex, nofollow');
 }
 assert.ok(!xml.includes('<loc>https://lityfied.com/watch/shorts</loc>'));assert.equal(gate('/watch/shorts').headers.get('x-robots-tag'),'noindex, nofollow');assert.ok(!xml.includes('<loc>https://lityfied.com/watch/party</loc>'));assert.equal(gate('/watch/party').headers.get('x-robots-tag'),'noindex, nofollow');
 assert.equal(gate('/watch/kids').headers.get('x-robots-tag'),'noindex, nofollow');
 assert.equal(gate('/api/inquiries').headers.get('x-robots-tag'),'noindex, nofollow');
 for(const route of privateRoutes){
  assert.ok(!xml.includes('<loc>https://lityfied.com'+route+'</loc>'),route);
  assert.equal(gate(route).headers.get('x-robots-tag'),'noindex, nofollow');
 }
});
test('public adult/general pages have route-specific CSP and executable inline scripts are exactly pinned',async()=>{
 for(const [route,file] of [['/universe/tv.html','tv'],['/universe/arcade.html','arcade'],['/invest','invest'],['/rights','rights']]){
  const h=await exact(route),csp=h['content-security-policy'],markup=read('public/universe/'+file+'.html');
  assert.ok(csp.startsWith("default-src 'none'"));
  for(const token of ["object-src 'none'","base-uri 'none'","form-action 'none'","frame-ancestors 'none'","worker-src 'none'"])assert.ok(csp.includes(token),[route,token]);
  assert.equal(h['referrer-policy'],'no-referrer');
  assert.ok(h['permissions-policy'].includes('payment=()'));
  const script=csp.split(';').find(x=>x.trim().startsWith('script-src'))||'';
  assert.doesNotMatch(script,/unsafe-inline|unsafe-eval|\*/);
  for(const m of markup.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
   if(/\bsrc\s*=|\btype\s*=\s*["']application\/ld\+json["']/i.test(m[1]))continue;
   assert.ok(script.includes(hash(m[2])),route+' executable inline script changed; update pinned CSP deliberately');
  }
  assert.doesNotMatch(markup,/<[^>]+\son\w+\s*=/i,route+' no inline executable event attributes');
 }
 const watch=await exact('/universe/tv.html');
 assert.match(watch['content-security-policy'],/media-src 'self' blob: https:\/\/litgnosis\.com https:\/\/assets\.science\.nasa\.gov; connect-src 'self'/);
 const arc=await exact('/universe/arcade.html');assert.match(arc['content-security-policy'],/connect-src 'none'/);
 const rights=await exact('/rights');const style=read('public/universe/rights.html').match(/<style>([\s\S]*?)<\/style>/)[1];
 assert.ok(rights['content-security-policy'].includes(hash(style)));
});
test('adult local planners and family TV retain separate deny-by-default network, privacy and cache policies',async()=>{
 for(const route of [...privateRoutes,'/watch/kids']){
  const h=await exact(route),csp=h['content-security-policy'];
  for(const token of ["default-src 'none'","connect-src 'none'","worker-src 'none'","object-src 'none'","base-uri 'none'","frame-ancestors 'none'","form-action 'none'"])assert.ok(csp.includes(token),[route,token]);
  assert.equal(h['cache-control'],'no-store');
  assert.equal(h['referrer-policy'],'no-referrer');
  for(const feature of ['camera=()','microphone=()','geolocation=()','payment=()'])assert.ok(h['permissions-policy'].includes(feature),[route,feature]);
  if(route!=='/watch/kids')assert.match(h['x-robots-tag'],/noindex/);
  if(route==='/universe/creator-review.html'||route.startsWith('/watch/')&&route!=='/watch/kids')assert.ok(csp.includes("media-src 'none'"));
 }
});

test('investor public portfolio links to reviewed Originals and creator exchange without claiming paid reach',()=>{
 const html=read('public/universe/invest.html');
 for(const route of ['/watch/originals','/watch/live','/watch/independent']) assert.ok(html.includes('href="'+route+'"'),route);
 assert.match(html,/55 verified public Lit Gnosis parent-brand releases as of January 1, 2027/);
 assert.match(html,/no claim of native streaming rights, standalone subscribers or paid reach/i);
 assert.match(html,/no securities offering/i);
});
