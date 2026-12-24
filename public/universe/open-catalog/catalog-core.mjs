/* Reviewed catalog only; no provider discovery, arbitrary embeds, or external media fetching. */
export const SCHEMA='lityfied-open-catalog/v1';
export const KINDS=Object.freeze({film:'Film',animation:'Animation',education:'Education',documentary:'Documentary',visualization:'Space & science visualization'});
const hosts=new Set([
 'archive.org','www.archive.org','loc.gov','www.loc.gov','commons.wikimedia.org',
 'blender.org','www.blender.org','studio.blender.org','cloud.blender.org','peach.blender.org','durian.blender.org','mango.blender.org','orange.blender.org',
 'nasa.gov','www.nasa.gov','science.nasa.gov','svs.gsfc.nasa.gov','images.nasa.gov',
 'ocw.mit.edu','openstax.org','www.openstax.org','gutenberg.org','www.gutenberg.org'
]);
const nasaMediaHosts=new Set(['assets.science.nasa.gov','svs.gsfc.nasa.gov']);
// Exact official WebMs individually reviewed for zero audio streams, CORS,
// duration and technical metadata. Three audio-bearing variants are excluded.
const nasaPrefix='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/';
const NASA_REVIEWED=Object.freeze([
 ['cosmic-cycles-1-the-sun','a014313/Cosmic_Cycles-The_Sun_Concert_50mbps.webm',639.572],
 ['cosmic-cycles-3-earth-as-art','a014319/Cosmic_Cycles-Earth_as_Art_Concert_1080.webm',361.828],
 ['cosmic-cycles-4-the-moon','a014320/MoonCosmicCycles_NoAudioH264.webm',618.133],
 ['cosmic-cycles-7-echoes-of-the-big-bang','a014323/Cosmic_Cycles-Echoes_of_the_Big_Bang_Concert_1080.webm',947.012]
].map(([page,path,seconds])=>Object.freeze({page:'https://science.nasa.gov/svs/'+page+'/',url:nasaPrefix+path,seconds,resolution:'1080p'})).concat([Object.freeze({page:'https://svs.gsfc.nasa.gov/4616/',url:'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004600/a004616/SeaIceAgeComp_noArrows_4k_rev1_1080p30.webm',seconds:208.7,resolution:'1080p'})]));

const rightsStatuses=new Set(['verified-public-domain','verified-licensed']);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function onlyKeys(value,keys,label){if(!record(value)||Object.keys(value).some(key=>!keys.includes(key)))throw Error('Unexpected '+label+' metadata');}
function phrase(value,label,max=800){
 if(typeof value!=='string'||!value.trim()||value.length>max||/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(value))throw Error('Invalid '+label);
 return value.trim();
}
function officialURL(value,label){
 if(typeof value!=='string'||value.length>2048)throw Error('Invalid '+label);
 let url;try{url=new URL(value);}catch{throw Error('Invalid '+label);}
 if(url.protocol!=='https:'||!hosts.has(url.hostname)||url.username||url.password||url.port||/\.(?:mp[34]|mov|m3u8|wav|ogg|webm|aac)(?:$|\/)/i.test(url.pathname))throw Error('Unapproved official page: '+label);
 return url.href;
}
const asset=(value,kind)=>{
 const formats={
  poster:/^\/universe\/open-catalog\/assets\/[a-z0-9][a-z0-9_-]{0,100}\.(?:webp|png|jpg|jpeg)$/,
  video:/^\/universe\/open-catalog\/media\/[a-z0-9][a-z0-9_-]{0,100}\.mp4$/,
  captions:/^\/universe\/open-catalog\/media\/[a-z0-9][a-z0-9_-]{0,100}\.vtt$/
 };
 if(typeof value!=='string'||!formats[kind].test(value))throw Error('Invalid local '+kind+' asset');
 return value;
};
function nasaMediaURL(value,officialPage,runtimeSeconds){
 if(typeof value!=='string'||value.length>2048)throw Error('Invalid reviewed NASA media');
 let url;try{url=new URL(value);}catch{throw Error('Invalid reviewed NASA media');}
 if(url.protocol!=='https:'||!nasaMediaHosts.has(url.hostname)||url.username||url.password||url.port||url.search||url.hash||!/^\/[A-Za-z0-9_./,~-]+\.(?:mp4|webm)$/i.test(url.pathname)||url.pathname.includes('..'))throw Error('Only exact reviewed NASA HTTPS video URLs are accepted');
 const prefix=url.hostname==='assets.science.nasa.gov'?'/content/dam/science/cds/svs/':'/vis/';
 if(!url.pathname.startsWith(prefix))throw Error('Unapproved NASA media path');
 // Prevent normalization of path traversal, host aliases, or encoded paths.
 if(url.href!==value)throw Error('Use the exact reviewed NASA HTTPS video URL');
 if(!NASA_REVIEWED.some(item=>item.url===value&&item.page===officialPage&&item.seconds===runtimeSeconds))throw Error('NASA media is not an exact reviewed page/source/duration match');
 return url.href;
}
function day(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Invalid review date');
 const parsed=new Date(value+'T00:00:00.000Z');
 if(!Number.isFinite(parsed.valueOf())||parsed.toISOString().slice(0,10)!==value)throw Error('Invalid review date');
 return value;
}
function normalizeEntry(entry){
 onlyKeys(entry,['id','title','year','kind','description','officialPage','rights','poster','runtimeSeconds','playback'],'catalog item');
 const {id,year,kind,rights}=entry;
 if(typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{1,79}$/.test(id))throw Error('Invalid title ID');
 if(!Number.isInteger(year)||year<1800||year>2100)throw Error('Invalid release year');
 if(!Object.hasOwn(KINDS,kind))throw Error('Unknown catalog kind');
 if(!record(rights)||!rightsStatuses.has(rights.status))throw Error('Not verified for catalog publication');
 onlyKeys(rights,['status','basis','attribution','sourceUrl','reviewedAt'],'rights');
 const item={
  id,title:phrase(entry.title,'title',180),year,kind,description:phrase(entry.description,'description',900),
  officialPage:officialURL(entry.officialPage,'official page'),
  rights:{status:rights.status,basis:phrase(rights.basis,'rights basis',1000),attribution:phrase(rights.attribution,'exact attribution',700),sourceUrl:officialURL(rights.sourceUrl,'rights source'),reviewedAt:day(rights.reviewedAt)}
 };
 if(entry.poster!==undefined)item.poster=asset(entry.poster,'poster');
 if(entry.runtimeSeconds!==undefined){
  if(!Number.isFinite(entry.runtimeSeconds)||entry.runtimeSeconds<=0||entry.runtimeSeconds>86400||Math.abs(entry.runtimeSeconds*1000-Math.round(entry.runtimeSeconds*1000))>1e-6)throw Error('Invalid reviewed runtime');item.runtimeSeconds=entry.runtimeSeconds;
 }
 if(entry.playback!==undefined){
  const p=entry.playback;
  onlyKeys(p,['type','src','verifiedSilent','captions','resolution'],'playback');
  if(!record(p)||!['local-silent-video','reviewed-remote-silent-video'].includes(p.type)||p.verifiedSilent!==true||!item.runtimeSeconds)throw Error('Playable media must be verified silent and have a measured runtime');
  item.playback={type:p.type,src:p.type==='local-silent-video'?asset(p.src,'video'):nasaMediaURL(p.src,item.officialPage,item.runtimeSeconds),verifiedSilent:true};
  if(p.captions!==undefined)item.playback.captions=asset(p.captions,'captions');
  if(p.resolution!==undefined){if(p.type!=='reviewed-remote-silent-video'||p.resolution!=='1080p')throw Error('Unverified resolution claim');item.playback.resolution=p.resolution;}
  if(p.type==='reviewed-remote-silent-video'){if(item.kind!=='visualization')throw Error('Reviewed NASA titles are science visualizations');item.playback.resolution='1080p';}
 }
 return item;
}
export function validateManifest(input){
 onlyKeys(input,['schema','entries'],'manifest');
 if(!record(input)||input.schema!==SCHEMA||!Array.isArray(input.entries)||input.entries.length>250)throw Error('Invalid reviewed catalog manifest');
 const seen=new Set();const entries=input.entries.map(entry=>{
  const item=normalizeEntry(entry);
  if(seen.has(item.id))throw Error('Duplicate reviewed title ID');seen.add(item.id);return item;
 });
 return {schema:SCHEMA,entries};
}
export function filterCatalog(items,{query='',kind='all',availability='all'}={}){
 const words=String(query).toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
 return items.filter(i=>(kind==='all'||i.kind===kind)&&(availability==='all'||(availability==='playable'?!!i.playback:availability==='source'?!i.playback:false))&&words.every(word=>(i.title+' '+i.description+' '+i.year+' '+i.rights.attribution+' '+KINDS[i.kind]).toLocaleLowerCase().includes(word)));
}
export function runtime(seconds){
 const rounded=Math.round(seconds),h=Math.floor(rounded/3600),m=Math.floor(rounded%3600/60),s=rounded%60;
 return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s).padStart(2,'0');
}
