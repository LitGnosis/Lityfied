// Fixed, first-party catalog only: no caller-supplied URLs, no audio proxy,
// no account state, no credentials. The browser validates all enclosure paths.
export const dynamic = 'force-dynamic';
const source='https://litgnosis.com/podcast.xml';
const MAX=512*1024;
let cache: { body: string; expires: number } | null=null;
let pending: Promise<string> | null=null;
const headers={
 'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff',
 'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
 'Cache-Control':'public, max-age=300, s-maxage=300','X-Robots-Tag':'noindex, nofollow'
};
async function refresh():Promise<string>{
 const r=await fetch(source,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6500),headers:{Accept:'application/rss+xml, application/xml, text/xml'}});
 if(!r.ok||!r.body||!/(?:xml|rss)/i.test(r.headers.get('content-type')||''))throw new Error('Feed unavailable');
 const declared=Number(r.headers.get('content-length')||0);
 if(declared>MAX)throw new Error('Feed too large');
 const reader=r.body.getReader();let size=0;const decoder=new TextDecoder('utf-8',{fatal:true});let body='';
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX)throw new Error('Feed too large');body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}
 finally{await reader.cancel().catch(()=>{});}
 if(!/^\s*(?:<\?xml[^>]*>\s*)?<rss\b/i.test(body)||/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(body))throw new Error('Invalid feed');
 cache={body,expires:Date.now()+300000};return body;
}
export async function GET(){
 try{
  if(cache&&cache.expires>Date.now())return new Response(cache.body,{headers});
  pending??=refresh().finally(()=>{pending=null;});
  return new Response(await pending,{headers});
 }catch{
  if(cache)return new Response(cache.body,{headers:{...headers,'Cache-Control':'no-store','X-Lityfied-Feed':'cached'}});
  return new Response('Official catalog temporarily unavailable',{status:503,headers:{...headers,'Cache-Control':'no-store'}});
 }
}
