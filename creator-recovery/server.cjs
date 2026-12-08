'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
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
const server=http.createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; media-src 'self' blob: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/health')return body(res,200,{ok:true,service:'lityfied-creator-lab-recovery',cloud:false,ai:false,serverRender:false});
 if(url.pathname==='/creator-lab/api'||url.pathname==='/api/creator-cloud')return body(res,503,{ok:false,error:'Cloud and AI services are not connected to this recovery build. Use local project storage.'});
 if(!['GET','HEAD'].includes(req.method))return body(res,405,{error:'method_not_allowed'});
 const entry=files[url.pathname];if(!entry)return body(res,404,{error:'not_found'});
 res.writeHead(200,{'Content-Type':entry[1]});if(req.method==='HEAD')return res.end();
 fs.createReadStream(path.join(__dirname,entry[0])).pipe(res);
});
server.listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('Lityfied Creator Lab recovery listening'));
