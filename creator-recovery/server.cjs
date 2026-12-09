'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {Readable}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const files={
 '/':['landing.html','text/html; charset=utf-8'],
 '/workspace':['index.html','text/html; charset=utf-8'],
 '/workspace/':['index.html','text/html; charset=utf-8'],
 '/landing.css':['landing.css','text/css; charset=utf-8'],
 '/examples.js':['examples.js','application/javascript; charset=utf-8'],
 '/index.html':['index.html','text/html; charset=utf-8'],
 '/app.js':['app.js','application/javascript; charset=utf-8'],
 '/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],
 '/icon.svg':['icon.svg','image/svg+xml']
};
const body=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))};
function origin(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Invalid HTTPS origin');
 return u.origin;
}
// Existing production API, overridable for isolated environments.
const upstream=origin(process.env.GROWTH_API_ORIGIN||'https://lityfied-growth-live-api-5697.onrender.com');
const upstreamOrigin=process.env.GROWTH_PUBLIC_ORIGIN?origin(process.env.GROWTH_PUBLIC_ORIGIN):upstream;
const publicOrigins=new Set((process.env.CREATOR_PUBLIC_ORIGINS||'https://lityfied.com,https://www.lityfied.com').split(',').map(s=>origin(s.trim())));
const storageOrigins=new Set((process.env.GROWTH_STORAGE_ORIGINS||'').split(',').filter(Boolean).map(s=>origin(s.trim())));
const pages=new Set(['/clip','/firefly','/unified','/leaddesk','/creative','/director','/omni','/manuscripts','/office','/billing/return']);
function target(p){
 if(p==='/admin'||p==='/core'||p.startsWith('/v1/launch-admin/'))return p;
 if(p==='/creator-lab/api'||p==='/api/creator-cloud')return '/v1/creator-cloud';
 if(p==='/health'||p==='/readyz'||p==='/healthz')return p;
 if(p==='/api/admin/live-verify'||/^\/api\/admin\/live-verify\/[0-9a-f-]{36}$/i.test(p))return p;
 if(p==='/webhooks/github'||p==='/webhooks/stripe'||p==='/v1/webhooks/stripe'||p==='/v1/webhooks/twilio')return p;
 if(/^\/p\/[a-z0-9-]+$/.test(p)||/^\/film-download\/[0-9a-f-]{36}$/i.test(p)||/^\/unsubscribe\/[0-9a-f-]{36}\/[0-9a-f]{64}$/i.test(p))return p;
 if(pages.has(p)||/^\/assets\/[a-zA-Z0-9_.-]+$/.test(p)||/^\/v1\/(clip|firefly|unified|leaddesk|creative|director|omni|manuscripts|free-office|office|public|pages|leads|analytics|webhooks|campaigns|jobs|billing|films)(\/|$)/.test(p))return p;
 return null;
}
async function proxy(req,res,url,destination){
 if(!upstream)return body(res,503,{ok:false,error:'Production API origin not configured'});
 const method=req.method;
 if(!['GET','HEAD','POST','PUT','PATCH','DELETE'].includes(method))return body(res,405,{error:'method_not_allowed'});
 const unsafe=!['GET','HEAD'].includes(method);
 const signedWebhook=['/webhooks/github','/webhooks/stripe','/v1/webhooks/stripe','/v1/webhooks/twilio'].includes(destination);
 const admin=destination.startsWith('/api/admin/live-verify');
 if(unsafe&&!signedWebhook&&!(admin&&!req.headers.origin)&&!publicOrigins.has(req.headers.origin))return body(res,403,{error:'Invalid request origin'});
 if(admin&&!req.headers.authorization)return body(res,401,{error:'Administrator token required'});
 const headers={accept:req.headers.accept||'*/*'};
 for(const k of ['content-type','cookie','authorization','if-match','range','stripe-signature','x-twilio-signature','x-hub-signature-256','x-github-delivery','x-github-event'])if(req.headers[k])headers[k]=req.headers[k];
 if(unsafe&&!signedWebhook)headers.origin=upstreamOrigin;
 let data;
 if(unsafe){
  const max=destination.startsWith('/v1/manuscripts')?8*1024*1024:2*1024*1024;
  const size=Number(req.headers['content-length']||0);
  if(!Number.isSafeInteger(size)||size<0||size>max)return body(res,413,{error:'Request too large'});
  const chunks=[];let count=0;
  for await(const chunk of req){count+=chunk.length;if(count>max){body(res,413,{error:'Request too large'});return;}chunks.push(chunk);}
  data=Buffer.concat(chunks);
  headers['content-length']=String(data.length);
 }
 const u=new URL(upstream+destination);
 u.search=url.search;
 const response=await fetch(u,{method,headers,body:data,redirect:'manual',signal:AbortSignal.timeout(65000)});
 for(const k of ['content-type','content-disposition','content-range','accept-ranges','cache-control','content-security-policy','referrer-policy','x-frame-options','x-content-type-options','retry-after']){
  const v=response.headers.get(k);if(v)res.setHeader(k,v);
 }
 const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);
 const location=response.headers.get('location');
 if(location){const next=new URL(location,u);if(next.origin===upstream||next.origin===upstreamOrigin)res.setHeader('Location',next.pathname+next.search);else if((destination.startsWith('/film-download/')||/^\/v1\/creative\/gallery\/[0-9a-f-]{36}\/watch$/i.test(destination))&&storageOrigins.has(next.origin)&&!next.username&&!next.password)res.setHeader('Location',next.href);else throw Error('Unexpected upstream redirect');}
 res.writeHead(response.status);
 if(method==='HEAD'||!response.body)return res.end();
 await pipeline(Readable.fromWeb(response.body),res);
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; media-src 'self' blob: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
 try{
  const url=new URL(req.url,'http://localhost');
  if(/%2f|%5c|%2e/i.test(url.pathname))return body(res,400,{error:'Invalid path'});
  const route=target(url.pathname);
  if(route)return await proxy(req,res,url,route);
  if(!['GET','HEAD'].includes(req.method))return body(res,405,{error:'method_not_allowed'});
  const entry=files[url.pathname];if(!entry)return body(res,404,{error:'not_found'});
  res.writeHead(200,{'Content-Type':entry[1]});if(req.method==='HEAD')return res.end();
  await pipeline(fs.createReadStream(path.join(__dirname,entry[0])),res);
 }catch(err){if(!res.headersSent)body(res,502,{ok:false,error:'Production service unavailable'});else res.destroy();}
});
server.requestTimeout=70000;
server.headersTimeout=15000;
server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('Lityfied Creator Lab listening'));
