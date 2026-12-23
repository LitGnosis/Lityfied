const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'proxy.ts'),'utf8')
 .replace(/^import .*\r?\n/,'').replaceAll('request: NextRequest','request').replaceAll('export ','');
const xml=fs.readFileSync(path.join(root,'public/sitemap.xml'),'utf8');
const fromSitemap=[...xml.matchAll(/<loc>https:\/\/lityfied\.com(\/[^<]*)<\/loc>/g)].map(m=>m[1]);
const env={RAILWAY_MIGRATION_READONLY:'true'};
const next=()=>({status:200,headers:new Headers()});
const replier={next,json:(_payload,{status,headers})=>({status,headers:new Headers(headers)})};
const proxy=vm.runInNewContext(source+'\nproxy',{NextResponse:replier,process:{env}});
function call(path='/licensing',opts={}){
 const {method='GET',host='lityfied.com',hostname='lityfied.com',search='',forwarded}=opts;
 const headers=new Headers();
 if(host!==null)headers.set('Host',host);
 if(forwarded)headers.set('X-Forwarded-Host',forwarded);
 return proxy({method,headers,nextUrl:{pathname:path,hostname,search}});
}
const noindex=r=>r.headers.get('X-Robots-Tag')==='noindex, nofollow';
test('canonical international endpoints are indexable only for exact signed-out GET and HEAD',()=>{
 assert.equal(new Set(fromSitemap).size,fromSitemap.length,'Duplicate sitemap canonical');
 for(const canonical of fromSitemap) assert.equal(noindex(call(canonical)),false,'Sitemap public URL is blocked by noindex: '+canonical);
 assert.ok(noindex(call('/certify')),'Non-operational certification stays available but out of search promotion');
 const rollout = ['/','/books','/guild','/invest','/channel-matrix.html','/es','/pt','/fr','/hi','/ja','/universe/continuum.html','/es/continuum','/pt/continuum','/fr/continuum','/hi/continuum','/ja/continuum'];
 for (const required of rollout) assert.ok(fromSitemap.includes(required),required);
 for(const path of rollout)for(const method of ['GET','HEAD']){
  const res=call(path,{method,hostname:"localhost"});
  assert.equal(res.status,200);
  assert.equal(res.headers.has('X-Robots-Tag'),false,path);
 }
 for(const path of rollout)for(const search of ['?ref=campaign','?preview=1'])for(const method of ['GET','HEAD']) assert.ok(noindex(call(path,{method,search})));
 for(const p of ['/universe/licensing.html','/license-terms.html','/workspace','/member','/creator-lab/film-api','/licensing/evasion','/robots.txt']){
  assert.ok(noindex(call(p)),p);
 }
});
test('preview and forwarded-only canonical claims remain noindex',()=>{
 const preview='lityfied-web-render.onrender.com';
 for(const o of [
  {host:preview,hostname:preview},{host:preview,hostname:'lityfied.com',forwarded:'lityfied.com'},
  {host:preview,hostname:'localhost',forwarded:'lityfied.com'},{host:null,forwarded:'lityfied.com'},
  {host:'www.lityfied.com',hostname:'www.lityfied.com'},{host:'lityfied.com.example.test',hostname:'lityfied.com.example.test'}
 ]) assert.ok(noindex(call('/licensing',o)));
});
test('API and mutation authorization paths are identical',()=>{
 for(const [p,method] of [['/api','GET'],['/api/custom','GET'],['/licensing','POST'],['/licensing','PUT'],['/licensing','DELETE'],['/api/inquiries','POST']]){
  const res=call(p,{method});assert.equal(res.status,403,p);assert.ok(noindex(res));
 }
 const probe=call('/api/inquiries');
 assert.equal(probe.status,200);assert.ok(noindex(probe));
 env.ENABLE_LITYFIED_INQUIRIES='true';
 try{const request=call('/api/inquiries',{method:'POST'});assert.equal(request.status,200);assert.ok(noindex(request));}
 finally{delete env.ENABLE_LITYFIED_INQUIRIES;}
 env.RAILWAY_MIGRATION_READONLY='false';
 try{assert.equal(call('/workspace').headers.has('X-Robots-Tag'),false);}
 finally{env.RAILWAY_MIGRATION_READONLY='true';}
});
