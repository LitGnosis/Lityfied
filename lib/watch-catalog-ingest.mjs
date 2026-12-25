/** Offline candidate intake only. Remote Archive metadata is untrusted.
 * Never downloads media, creates playback URLs, approves rights, or publishes. */
export const CANDIDATE_SCHEMA='lityfied-watch-candidates/v1';
export const SOURCE_QUERIES=Object.freeze({
 spirituality:'mediatype:movies AND (subject:spirituality OR subject:religion OR subject:meditation OR subject:gospel)',
 psychology:'mediatype:movies AND (subject:psychology OR subject:"human behavior" OR subject:philosophy)',
 classic_tv:'mediatype:movies AND collection:classic_tv',
 pdcartooncollection:'mediatype:movies AND collection:pdcartooncollection',
 animationandcartoons:'mediatype:movies AND collection:animationandcartoons',
 educationalfilms:'mediatype:movies AND collection:educationalfilms',
 SciFi_Horror:'mediatype:movies AND collection:SciFi_Horror',
 Film_Noir:'mediatype:movies AND collection:Film_Noir',
 martial_arts:'mediatype:movies AND subject:"martial arts"',
 feature_films:'mediatype:movies AND collection:feature_films',
 etree:'mediatype:movies AND collection:etree',
 nasa:'mediatype:movies AND collection:nasa',
 physiology:'mediatype:movies AND (subject:physiology OR subject:anatomy OR subject:"human body" OR subject:neuroscience)',
 strategy_philosophy:'mediatype:movies AND (subject:"strategic philosophy" OR subject:Machiavelli OR creator:"Niccolò Machiavelli" OR title:"The Prince")',
 analytical_psychology:'mediatype:movies AND (subject:"Carl Jung" OR subject:"Sigmund Freud" OR creator:"Carl Jung" OR creator:"Sigmund Freud" OR subject:"analytical psychology")',
 new_thought:'mediatype:movies AND (subject:"New Thought" OR subject:"Neville Goddard" OR subject:"Florence Scovel Shinn" OR subject:"James Allen" OR creator:"Neville Goddard" OR creator:"Florence Scovel Shinn" OR creator:"James Allen")',
 stoicism:'mediatype:movies AND (subject:Stoicism OR subject:"Marcus Aurelius" OR subject:Epictetus OR subject:Seneca OR creator:"Marcus Aurelius" OR creator:Epictetus OR creator:Seneca)',
 eastern_philosophy:'mediatype:movies AND (subject:Taoism OR subject:"Lao Tzu" OR subject:"Swami Vivekananda" OR subject:"Paramahansa Yogananda" OR creator:"Lao Tzu" OR creator:"Swami Vivekananda" OR creator:"Paramahansa Yogananda")',
 william_james:'mediatype:movies AND (subject:"William James" OR creator:"William James" OR subject:pragmatism)',
 mythology_religion:'mediatype:movies AND (subject:"Joseph Campbell" OR creator:"Joseph Campbell" OR subject:"comparative mythology" OR subject:"comparative religion")'
});
export const MAX_ROWS=10,MAX_PAGES=2,MAX_INSPECTIONS=12,MAX_REMOTE_BYTES=2*1024*1024,MAX_CANDIDATES=1000,REQUEST_TIMEOUT_MS=12000;
const ARCHIVE='https://archive.org',FIELDS=Object.freeze(['identifier','title','mediatype','collection','subject','licenseurl','date','creator','description']);
const ID=/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
export const NASA_PAGES=Object.freeze([
 ['cosmic-cycles-1-the-sun','Cosmic Cycles 1: The Sun'],
 ['cosmic-cycles-2-earth-our-home','Cosmic Cycles 2: Earth, Our Home'],
 ['cosmic-cycles-3-earth-as-art','Cosmic Cycles 3: Earth as Art'],
 ['cosmic-cycles-4-the-moon','Cosmic Cycles 4: The Moon'],
 ['cosmic-cycles-5-planetary-fantasia','Cosmic Cycles 5: Planetary Fantasia'],
 ['cosmic-cycles-6-travelers-dart-and-osiris-rex','Cosmic Cycles 6: Travelers – DART and OSIRIS-REx'],
 ['cosmic-cycles-7-echoes-of-the-big-bang','Cosmic Cycles 7: Echoes of the Big Bang']
].map(([slug,title])=>Object.freeze({key:'nasa:'+slug,title,officialPage:'https://science.nasa.gov/svs/'+slug+'/',rightsSourceHint:'https://science.nasa.gov/svs/svs-faq/'})));
const BLENDER_PAGES=[
 ['tears-of-steel','Tears of Steel'],['sintel','Sintel'],['elephants-dream','Elephants Dream'],['big-buck-bunny','Big Buck Bunny']
].map(([slug,title])=>({key:'blender:'+slug,title,officialPage:'https://studio.blender.org/projects/'+slug+'/',rightsSourceHint:null}));
const OTHER_TARGETS=[
 ['holy-ghost-people','Holy Ghost People'],['night-of-the-living-dead','Night of the Living Dead'],['carnival-of-souls','Carnival of Souls'],
 ['doa','D.O.A.'],['his-girl-friday','His Girl Friday'],['superman-mechanical-monsters','Superman: The Mechanical Monsters'],
 ['popeye-sindbad','Popeye the Sailor Meets Sindbad the Sailor']
].map(([slug,title])=>({key:'manual:'+slug,title,officialPage:null,rightsSourceHint:null}));
export const MANUAL_TARGETS=Object.freeze([...BLENDER_PAGES,...OTHER_TARGETS,...NASA_PAGES].map(o=>Object.freeze({...o,status:'pending-rights-review'})));
const plain=(s,max)=>typeof s==='string'?s.replace(/<[^>]{0,1000}>/g,' ').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):'';
const first=(v,max)=>plain(Array.isArray(v)?v[0]:v,max);
const values=(v,max=100)=>[...new Set((Array.isArray(v)?v:[v]).slice(0,30).map(x=>plain(x,max)).filter(Boolean))].sort();
const validId=v=>typeof v==='string'&&ID.test(v)&&!v.includes('..');
const exact=(obj,keys)=>obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
const sourceValid=id=>typeof id==='string'&&Object.hasOwn(SOURCE_QUERIES,id);
function boundInt(v,min,max){if(!Number.isInteger(v)||v<min||v>max)throw Error('Invalid catalog request bound');return v;}
export function archiveSearchURL(source,{rows=5,page=1}={}){
 if(!sourceValid(source))throw Error('Unknown catalog source');
 boundInt(rows,1,MAX_ROWS);boundInt(page,1,MAX_PAGES);
 const q=new URL('/advancedsearch.php',ARCHIVE);
 q.searchParams.set('q',SOURCE_QUERIES[source]);
 for(const f of FIELDS)q.searchParams.append('fl[]',f);
 q.searchParams.set('rows',String(rows));q.searchParams.set('page',String(page));
 q.searchParams.append('sort[]','identifier asc');q.searchParams.set('output','json');
 return q;
}
export function archiveMetadataURL(identifier){
 if(!validId(identifier))throw Error('Invalid Archive identifier');
 return new URL('/metadata/'+identifier,ARCHIVE);
}
/** Positive allowlist, exact methods and URL generation. No arbitrary host, path,
 * search string, auth, private address, media endpoint, credential or redirect. */
export function isAllowedMetadataURL(input){
 let u;try{u=new URL(input);}catch{return false;}
 if((typeof input==='string'&&input!==u.href)||u.origin!==ARCHIVE||u.username||u.password||u.hash||u.port)return false;
 if(u.pathname==='/advancedsearch.php'){
  const source=Object.keys(SOURCE_QUERIES).find(k=>SOURCE_QUERIES[k]===u.searchParams.get('q'));
  try{return !!source&&u.href===archiveSearchURL(source,{rows:Number(u.searchParams.get('rows')),page:Number(u.searchParams.get('page'))}).href;}catch{return false;}
 }
 const m=/^\/metadata\/([A-Za-z0-9][A-Za-z0-9_.-]{0,127})$/.exec(u.pathname);
 return !!m&&validId(m[1])&&!u.search&&u.href===archiveMetadataURL(m[1]).href;
}
export async function fetchArchiveJSON(url,{fetchImpl=globalThis.fetch}={}){
 if(!isAllowedMetadataURL(url))throw Error('Blocked metadata URL');
 const href=new URL(url).href,signal=AbortSignal.timeout(REQUEST_TIMEOUT_MS);
 const r=await fetchImpl(href,{method:'GET',redirect:'error',signal,headers:{Accept:'application/json','User-Agent':'LityfiedCatalogReview/1.0'}});
 if(!r||r.redirected||r.status!==200||(r.url&&r.url!==href)||!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))throw Error('Unexpected metadata response');
 const length=r.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_REMOTE_BYTES))throw Error('Metadata response too large');
 if(!r.body)throw Error('Empty metadata response');
 const reader=r.body.getReader();let size=0;const chunks=[];
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_REMOTE_BYTES){await reader.cancel();throw Error('Metadata response too large');}chunks.push(value);}
 }finally{reader.releaseLock();}
 const raw=Buffer.concat(chunks.map(x=>Buffer.from(x)),size).toString('utf8');
 try{return JSON.parse(raw);}catch{throw Error('Invalid metadata JSON');}
}
const licenseHosts=new Set(['creativecommons.org','www.creativecommons.org','archive.org','www.archive.org','rightsstatements.org','www.rightsstatements.org','nasa.gov','www.nasa.gov','science.nasa.gov','loc.gov','www.loc.gov']);
const claimText=v=>{const s=first(v,500);if(!s)return null;try{const u=new URL(s);return u.protocol==='https:'&&licenseHosts.has(u.hostname)&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash?u.href:null;}catch{return null;}};
function metadataFields(m){
 return {title:first(m.title,200),description:first(m.description,800),dateClaim:first(m.date,60),creatorClaim:first(m.creator,200),collectionClaims:values(m.collection,100),subjectClaims:values(m.subject,100),licenseUrlClaim:claimText(m.licenseurl)};
}
const pendingArchive=(identifier,sources,metadata,itemMetadata=null)=>({identifier,itemPage:ARCHIVE+'/details/'+identifier,sources,status:'pending-rights-review',metadata,itemMetadata});
export function archiveCandidates(payload,source,{rows=MAX_ROWS}={}){
 if(!sourceValid(source))throw Error('Unknown source');
 boundInt(rows,1,MAX_ROWS);
 const docs=payload?.response?.docs;
 if(!Array.isArray(docs)||docs.length>rows)throw Error('Invalid Archive search response');
 const seen=new Set(),candidates=[];
 for(const m of docs){
  if(!m||!validId(m.identifier)||seen.has(m.identifier)||m.mediatype!=='movies')continue;
  const metadata=metadataFields(m);if(!metadata.title)continue;
  seen.add(m.identifier);candidates.push(pendingArchive(m.identifier,[source],metadata));
 }
 return candidates;
}
export function archiveItemMetadata(payload,identifier){
 if(!validId(identifier)||!payload?.metadata||payload.metadata.identifier!==identifier||payload.metadata.mediatype!=='movies')throw Error('Item metadata does not match candidate');
 const m=payload.metadata;
 // No media file paths, URLs or thumbnails are copied or fetched. A provider's
 // uploader-supplied rights claim/subject is evidence to inspect, not approval.
 return {...metadataFields(m),rightsTextClaim:first(m.rights,800),durationClaim:first(m.runtime,80)};
}
const MKEYS=['title','description','dateClaim','creatorClaim','collectionClaims','subjectClaims','licenseUrlClaim'];
function validStoredMetadata(v,full=false){
 const keys=full?[...MKEYS,'rightsTextClaim','durationClaim']:MKEYS;
 if(!exact(v,keys))return false;
 const limits={title:200,description:800,dateClaim:60,creatorClaim:200,rightsTextClaim:800,durationClaim:80};
 for(const k of keys){
  if(k==='licenseUrlClaim'){if(v[k]!==null&&claimText(v[k])!==v[k])return false;}
  else if(k.endsWith('Claims')){if(!Array.isArray(v[k])||v[k].length>30||v[k].some(x=>typeof x!=='string'||plain(x,100)!==x)||new Set(v[k]).size!==v[k].length)return false;}
  else if(typeof v[k]!=='string'||v[k].length>limits[k]||/[\u0000-\u001f\u007f]/.test(v[k]))return false;
 }
 return true;
}
export function validateCandidateQueue(queue){
 if(!exact(queue,['schema','candidates','manualTargets'])||queue.schema!==CANDIDATE_SCHEMA||!Array.isArray(queue.candidates)||queue.candidates.length>MAX_CANDIDATES||JSON.stringify(queue.manualTargets)!==JSON.stringify(MANUAL_TARGETS))throw Error('Invalid private candidate queue');
 const seen=new Set();
 for(const c of queue.candidates){
  if(!exact(c,['identifier','itemPage','sources','status','metadata','itemMetadata'])||!validId(c.identifier)||c.itemPage!==ARCHIVE+'/details/'+c.identifier||seen.has(c.identifier)||c.status!=='pending-rights-review'||!Array.isArray(c.sources)||!c.sources.length||c.sources.some(x=>!sourceValid(x))||new Set(c.sources).size!==c.sources.length||!validStoredMetadata(c.metadata)||!c.metadata.title||!(c.itemMetadata===null||validStoredMetadata(c.itemMetadata,true)))throw Error('Invalid pending candidate');
  seen.add(c.identifier);
 }
 return queue;
}
export function emptyQueue(){return {schema:CANDIDATE_SCHEMA,candidates:[],manualTargets:MANUAL_TARGETS};}
export function mergeCandidates(queue,incoming){
 validateCandidateQueue(queue);
 const index=new Map(queue.candidates.map(c=>[c.identifier,c]));
 for(const item of incoming){
  const old=index.get(item.identifier);
  if(old){
   // Preserve first evidence and separately inspected item metadata; merging a
   // second collection never changes status or creates an extra candidate.
   index.set(item.identifier,{...old,sources:[...new Set([...old.sources,...item.sources])].sort()});
  }else{
   if(index.size>=MAX_CANDIDATES)throw Error('Private candidate queue capacity reached');
   index.set(item.identifier,{...item,sources:[...item.sources].sort()});
  }
 }
 return validateCandidateQueue({schema:CANDIDATE_SCHEMA,candidates:[...index.values()].sort((a,b)=>a.identifier<b.identifier?-1:a.identifier>b.identifier?1:0),manualTargets:MANUAL_TARGETS});
}
export function attachItemMetadata(queue,identifier,payload){
 validateCandidateQueue(queue);
 if(!queue.candidates.some(c=>c.identifier===identifier))throw Error('Inspect only an existing candidate');
 const metadata=archiveItemMetadata(payload,identifier);
 return validateCandidateQueue({...queue,candidates:queue.candidates.map(c=>c.identifier===identifier?{...c,itemMetadata:metadata}:c)});
}
