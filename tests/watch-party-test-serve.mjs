import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {Readable} from 'node:stream';
import {createWatchPartyHandler} from '../lib/watch-party-http.mjs';
const origin='http://127.0.0.1:19192',api=createWatchPartyHandler({enabled:()=>process.env.WATCH_PARTY_TEST_ENABLED!=='0',allowedOrigin:origin});
const root='/universe/watch-party/',files=new Map([[root+'index.html','public'+root+'index.html'],[root+'party.css','public'+root+'party.css'],[root+'party.js','public'+root+'party.js']]);
const csp="default-src 'none'; script-src 'self'; style-src 'self'; media-src 'self'; connect-src 'self'; img-src 'self'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
createServer(async(req,res)=>{
 try{
  if(req.url==='/api/watch-party'){
   const r=await api(new Request(origin+req.url,{method:req.method,headers:req.headers,body:Readable.toWeb(req),duplex:'half'}));
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;
  }
  if(req.url==='/watch/party'||/^\/watch\/party\/[A-Za-z0-9_-]{24}$/.test(req.url)){
   const code=req.url.split('/')[3];res.writeHead(307,{location:root+'index.html'+(code?'#'+code:''),'Cache-Control':'no-store'});res.end();return;
  }
  if(req.url==='/universe/the-borrowed-door.mp4'){
   // Controlled silent synthetic QA clip only; never publish as a first-party film.
   const bytes=await readFile(process.env.WATCH_PARTY_FIXTURE_MP4||'fixture-film.mp4'),range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
   const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes'};
   if(range){const s=+range[1],e=range[2]?Math.min(+range[2],bytes.length-1):bytes.length-1;if(s>e){res.writeHead(416);res.end();return}res.writeHead(206,{...headers,'Content-Range':`bytes ${s}-${e}/${bytes.length}`,'Content-Length':e-s+1});res.end(bytes.subarray(s,e+1));return}
   res.writeHead(200,{...headers,'Content-Length':bytes.length});res.end(bytes);return;
  }
  if(/\/universe\/the-borrowed-door-(en|es)\.vtt$/.test(req.url)){res.writeHead(200,{'Content-Type':'text/vtt'});res.end('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nSilent test fixture\n');return}
  const f=files.get(req.url);if(!f){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':f.endsWith('.css')?'text/css':f.endsWith('.js')?'text/javascript':'text/html','Content-Security-Policy':csp,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end(await readFile(f))
 }catch{res.writeHead(500);res.end()}
}).listen(19192,'127.0.0.1')
