'use strict';
const prefix='lityfied-daily-ritual-';
const cacheName=prefix+'v2';
const scope=new URL(self.registration.scope);
const assets=['index.html','ritual.js','daily-ritual.js','ritual.css','manifest.json','icon-192.png','icon-512.png'].map(n=>new URL(n,scope).href);
const list=new Set(assets);
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  if(scope.pathname!=='/daily-ritual/'||scope.origin!==self.location.origin)throw Error('Unexpected worker scope');
  const packets=await Promise.all(assets.map(async href=>{
   const response=await fetch(href,{credentials:'omit',cache:'reload',redirect:'error'});
   if(!response.ok||response.url!==href||response.redirected)throw Error('Invalid shell response');
   if(href.endsWith('index.html')&&!response.headers.get('content-type')?.includes('text/html'))throw Error('Invalid shell MIME');
   return [href,response];
  }));
  const cache=await caches.open(cacheName);
  await Promise.all(packets.map(([url,response])=>cache.put(url,response)));
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name)})());
});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||event.request.headers?.has('authorization')||event.request.headers?.has('range')||!list.has(event.request.url))return;
 event.respondWith((async()=>{const cache=await caches.open(cacheName);return (await cache.match(event.request.url))||fetch(event.request)})());
});

