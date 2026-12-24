import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {Readable} from 'node:stream';
import {createAuraHandler} from '../lib/aura-room-http.mjs';
const origin='http://127.0.0.1:19191',api=createAuraHandler({enabled:()=>true,allowedOrigin:origin});
const root='/universe/games/sovereign-aura/',files=new Map([[root+'online/','public'+root+'online/index.html'],[root+'online/index.html','public'+root+'online/index.html'],[root+'online/online.css','public'+root+'online/online.css'],[root+'online/online.js','public'+root+'online/online.js'],[root+'game.css','public'+root+'game.css']]);
createServer(async(req,res)=>{
 try{
 if(req.url==='/api/aura-room'){
  const routed=new Request(origin+req.url,{method:req.method,headers:req.headers,body:Readable.toWeb(req),duplex:'half'});
  const data=await routed.clone().json().catch(()=>null);
  const waiting=['create','join'].includes(data?.action)?Number(process.env.AURA_TEST_OPEN_DELAY_MS)||0:0;
  const delay=waiting||Number(process.env.AURA_TEST_DELAY_MS)||0;
  if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));
  const r=await api(routed);
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return
 }
 const f=files.get(req.url);if(!f){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Content-Type':f.endsWith('.css')?'text/css':f.endsWith('.js')?'text/javascript':'text/html','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"});
 res.end(await readFile(f))
 }catch{res.writeHead(500);res.end()}
}).listen(19191,'127.0.0.1')


