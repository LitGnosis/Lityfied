#!/usr/bin/env node
// Read-only: Node 18+. Optional LITYFIED_BASE_URL=https://approved-preview.example
// When your environment requires an HTTPS proxy use Node's supported proxy configuration.
const base = new URL(process.env.LITYFIED_BASE_URL || 'https://lityfied.com');
if (base.username || base.password || base.search || base.hash || base.pathname !== '/' ||
    (base.protocol !== 'https:' && !(base.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(base.hostname)))) {
  throw new Error('Supply a bare HTTPS origin (or local HTTP for development), with no credentials.');
}
const teaser = '/universe/studio-front/programming-teaser-inline.mp4';
const ident = '/universe/lityfied-studio-ident.mp4';
const checks = [
  {path:'/', marker:/Illumination Continuum/i},
  {path:'/watch', finalPath:'/universe/tv.html', marker:/Screening Network/i, screening:true},
  {path:'/universe/tv.html', marker:/Screening Network/i, screening:true},
  {path:'/metaverse.html', marker:/Illumination Continuum/i},
  {path:'/universe/tales.html', marker:/Tales From the Unprogrammed/i},
  {path:'/academy.html', marker:/Academy/i},
  {path:'/escape-the-construct.html', marker:/Escape the Construct/i},
  {path:'/creator-lab/landing.html', marker:/Lityfied/i},
  {path:'/research/index.html', marker:/Institute|Unexamined Conditioning/i},
  {path:'/press.html', marker:/Press/i},
  {path:teaser, range:true},
  {path:ident, range:true},
];
async function check(item) {
  const {path, finalPath=path, marker, screening, range} = item;
  let url = new URL(path, base), response;
  const start = Date.now(), controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const headers = {'user-agent':'Lityfied-Public-Smoke/1.1', accept:range?'video/mp4':'text/html'};
    if (range) headers.range='bytes=0-1';
    // Reject unexpected destinations before issuing any request to them.
    for (let hops=0; ; hops++) {
      response = await fetch(url, {redirect:'manual', signal:controller.signal, headers});
      if (![301,302,303,307,308].includes(response.status)) break;
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (hops>=3 || !location) throw new Error('Unexpected redirect chain');
      const next = new URL(location,url);
      if (next.origin!==base.origin || next.username || next.password || next.search || next.hash) {
        throw new Error('Redirect outside the approved origin or carrying unexpected parameters');
      }
      if (![path,finalPath].includes(next.pathname)) throw new Error('Unexpected same-origin target: '+next.pathname);
      url=next;
    }
    if (url.pathname!==finalPath) throw new Error('Expected final path '+finalPath);
    const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (range) {
      if (response.status!==206 || type!=='video/mp4' ||
          response.headers.get('accept-ranges')?.toLowerCase()!=='bytes' ||
          !/^bytes 0-1\/[1-9]\d{2,}$/.test(response.headers.get('content-range')||'') ||
          response.headers.get('content-length')!=='2') {
        throw new Error('Expected seekable video/mp4 with a two-byte partial response (HTTP '+response.status+')');
      }
      const body=await response.arrayBuffer();
      if (body.byteLength!==2) throw new Error('Wrong number of range bytes');
    } else {
      if (response.status!==200 || type!=='text/html') throw new Error('Expected HTML 200; got HTTP '+response.status);
      const body = await response.text();
      if (!marker.test(body)) throw new Error('Expected page marker absent');
      if (!/<title(?:\s[^>]*)?>\s*[^<]+<\/title>/i.test(body)) throw new Error('Page title missing');
      if (screening) {
        const canonical = new URL('/universe/tv.html',base).href;
        const templateCanonical='https://lityfied.com/universe/tv.html';
        if (!body.includes('rel="canonical" href="'+canonical+'"') &&
            !body.includes('rel="canonical" href="'+templateCanonical+'"')) throw new Error('Watch canonical missing');
        const players = Array.from(body.matchAll(/<video\b[^>]*>[\s\S]*?<\/video>/gi), m=>m[0]);
        for (const [id,mp4] of [['teaser',teaser],['ident',ident]]) {
          const player=players.find(s=>s.includes('data-resume-id="'+id+'"'));
          if (!player || !player.includes('playsinline') || !player.includes('controls') ||
              !player.includes('<source src="'+mp4+'" type="video/mp4">') ||
              /<video\b[^>]*\bautoplay\b/i.test(player)) throw new Error('Missing safe inline player: '+id);
        }
      }
    }
    return {path,status:response.status,pass:true,elapsedMs:Date.now()-start};
  } catch (error) {
    return {path,pass:false,error:String(error.message||error),elapsedMs:Date.now()-start};
  } finally {
    clearTimeout(timer);
    if (response?.body && !response.bodyUsed) await response.body.cancel().catch(()=>{});
  }
}
const results = [];
for (const item of checks) results.push(await check(item));
console.log(JSON.stringify({checkedAt:new Date().toISOString(),origin:base.origin,checks:results,
  scope:'HTTP, screening markup and MP4 byte ranges only; not native playback, accessibility, commerce or rights verification'},null,2));
if (results.some(result=>!result.pass)) process.exitCode=1;
