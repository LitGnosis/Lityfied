export const MAX_ENTRIES = 100;
export const MAX_FILE = 512 * 1024;
const kinds = new Set(['playlist','feed','video','stream','audio']);
const text = (v,n=160) => typeof v === 'string' ? v.trim().replace(/\s+/g,' ').slice(0,n) : '';
export function normalizeEntry(entry) {
  if (!entry || typeof entry !== 'object' || !kinds.has(entry.kind)) throw Error('Unsupported source type.');
  const raw = typeof entry.url === 'string' ? entry.url.trim() : '';
  if (raw.length > 1024 || /[\x00-\x20\x7f\\]/.test(raw)) throw Error('Enter a public HTTPS source without spaces.');
  let url; try { url = new URL(raw); } catch { throw Error('Enter a complete HTTPS URL.'); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash ||
      !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host) ||
      !/[a-z]{2,}$/.test(host) || /(?:^|\.)(?:localhost|local|internal|lan|test|invalid|onion|home|arpa|example)$/.test(host)) throw Error('Use a public HTTPS domain, not credentials, private-network addresses or fragments.');
  if (entry.kind === 'playlist') {
    if (!['youtube.com','www.youtube.com','m.youtube.com'].includes(host) || url.pathname !== '/playlist' ||
        [...url.searchParams.keys()].length !== 1 || !/^[A-Za-z0-9_-]{10,100}$/.test(url.searchParams.get('list') || ''))
      throw Error('Use the public YouTube playlist URL containing only its list ID.');
    url = new URL('https://www.youtube.com/playlist?list='+url.searchParams.get('list'));
  } else {
    // Deliberately reject query strings, even benign ones: no signed or private URLs in a handoff file.
    if (url.search) throw Error('Remove query strings; private, signed and tracking URLs are not accepted.');
    const suffix = {video:/\.mp4$/i,stream:/\.m3u8$/i,audio:/\.(mp3|m4a|ogg|wav)$/i}[entry.kind];
    if (suffix && !suffix.test(url.pathname)) throw Error('Source URL does not match the selected file type.');
    if (entry.kind === 'feed' && !/(?:\.xml|\.rss|\.atom|\/feed\/?|\/rss\/?)$/i.test(url.pathname)) throw Error('Use a direct RSS or Atom feed URL.');
  }
  const title = text(entry.title);
  if (!title) throw Error('Each source needs a title.');
  return {kind:entry.kind,title,url:url.href};
}
export function mergeEntries(previous, incoming) {
  const result = new Map(previous.map(e=>[e.kind+' '+e.url,e]));
  let added=0,rejected=0,duplicate=0;
  for(const raw of incoming.slice(0,MAX_ENTRIES+1)){
    let entry; try{entry=normalizeEntry(raw)}catch{rejected++;continue}
    const id=entry.kind+' '+entry.url;
    if(result.has(id)){duplicate++;continue}
    if(result.size>=MAX_ENTRIES){rejected++;continue}
    result.set(id,entry);added++;
  }
  return {entries:[...result.values()],added,rejected:rejected+Math.max(0,incoming.length-MAX_ENTRIES-1),duplicate};
}
export function parseManifest(source) {
  const data=JSON.parse(source);
  if(!data || data.schema!=='lityfied-private-channel/v1' || !Array.isArray(data.entries) || data.entries.length>MAX_ENTRIES) throw Error('Use a Lityfied channel JSON file (maximum 100 entries).');
  return {name:text(data.name),entries:data.entries};
}
function inferKind(url) {
  try {
    const parsed=new URL(url);
    if (/\.mp4$/i.test(parsed.pathname)) return 'video';
    if (/\.m3u8$/i.test(parsed.pathname)) return 'stream';
    if (/\.(mp3|m4a|ogg|wav)$/i.test(parsed.pathname)) return 'audio';
    if (/\.xml$|\.rss$|\.atom$|\/feed\/?$|\/rss\/?$/i.test(parsed.pathname)) return 'feed';
    if(parsed.pathname==='/playlist') return 'playlist';
  } catch {}
  return null;
}
export function parseM3U(source) {
  const lines=source.split(/\r?\n/);
  if (!/^\s*#EXTM3U(?:\s|$)/.test(source)) throw Error('Use an extended M3U text playlist.');
  // HLS media/variant manifests contain segment references, not channel-level entries.
  if(lines.some(line=>/^#EXT-X-/i.test(line.trim()))) throw Error('Add a public HLS manifest URL as a stream source instead of importing media segments.');
  let name=''; const entries=[];
  for(const line of lines){
    const value=line.trim();
    if(value.startsWith('#EXTINF:')){name=value.includes(',')?value.slice(value.indexOf(',')+1).trim():''; continue}
    if(!value || value.startsWith('#'))continue;
    const kind=inferKind(value);
    entries.push({kind,title:name||'Playlist source',url:value});name='';
    if(entries.length>MAX_ENTRIES) throw Error('Playlist exceeds the 100-source limit.');
  }
  return {entries};
}
export function parseFeed(source, DOMParserClass) {
  // No external entity or DTD parsing; no HTML parser and nothing is injected into the page.
  if (/<!\s*(DOCTYPE|ENTITY)/i.test(source) || /<\?xml-stylesheet/i.test(source)) throw Error('Feed DTDs, entities and stylesheets are not accepted.');
  const doc=new DOMParserClass().parseFromString(source,'application/xml');
  if(doc.getElementsByTagName('parsererror').length || !['rss','feed'].includes(doc.documentElement?.localName)) throw Error('Use a valid RSS or Atom XML file.');
  const elements=[...doc.getElementsByTagNameNS('*','item'),...doc.getElementsByTagNameNS('*','entry')];
  if(elements.length>MAX_ENTRIES) throw Error('Feed exceeds the 100-entry limit.');
  const entries=[];
  for(const item of elements){
    const title=[...item.children].find(n=>n.localName==='title')?.textContent || '';
    const enclosures=[...item.getElementsByTagNameNS('*','enclosure'),...item.getElementsByTagNameNS('*','content')].map(n=>n.getAttribute('url')||'');
    enclosures.push(...[...item.getElementsByTagNameNS('*','link')].filter(n=>n.getAttribute('rel')==='enclosure').map(n=>n.getAttribute('href')||''));
    if(enclosures.length===0){entries.push({kind:null,title,url:''});continue}
    for(const raw of enclosures) {
      entries.push({kind:inferKind(raw),title,url:raw});
      if(entries.length>MAX_ENTRIES) throw Error('Feed exceeds the 100-source limit.');
    }
  }
  return {entries};
}
export function serializeChannel(name,entries) {
  const normalized=entries.map(normalizeEntry);
  if(normalized.length>MAX_ENTRIES || !text(name)) throw Error('Name the lineup before exporting.');
  return JSON.stringify({schema:'lityfied-private-channel/v1',name:text(name),status:'private-draft',entries:normalized},null,2);
}
