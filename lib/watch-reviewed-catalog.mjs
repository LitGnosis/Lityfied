/** Validate an independently curated adult-only public manifest. Structure
 * validation is NOT evidence of actual rights, age suitability, duration,
 * source identity or silence. No network or publication happens here. */
import {NASA_PAGES} from './watch-catalog-ingest.mjs';
export const REVIEWED_CATALOG_SCHEMA='lityfied-open-catalog/v1';
const hosts=new Set(['archive.org','www.archive.org','loc.gov','www.loc.gov','commons.wikimedia.org','blender.org','www.blender.org','studio.blender.org','cloud.blender.org','peach.blender.org','durian.blender.org','mango.blender.org','orange.blender.org','nasa.gov','www.nasa.gov','science.nasa.gov','svs.gsfc.nasa.gov','ocw.mit.edu','openstax.org','www.openstax.org','gutenberg.org','www.gutenberg.org']);
// Explicit source/media pairs supplied after rights, CORS, range and video-only
// track probes. A matching NASA hostname alone cannot authorize playback.
const prefix='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/';
const nasaPairRows=[
 ['cosmic-cycles-1-the-sun','a014313/Cosmic_Cycles-The_Sun_Concert_50mbps.webm',639.572],
 ['cosmic-cycles-3-earth-as-art','a014319/Cosmic_Cycles-Earth_as_Art_Concert_1080.webm',361.828],
 ['cosmic-cycles-4-the-moon','a014320/MoonCosmicCycles_NoAudioH264.webm',618.133],
 ['cosmic-cycles-7-echoes-of-the-big-bang','a014323/Cosmic_Cycles-Echoes_of_the_Big_Bang_Concert_1080.webm',947.012]
];
const exactNasaPairs=new Map(nasaPairRows.map(([slug,file,runtimeSeconds])=>[
 NASA_PAGES.find(x=>x.key==='nasa:'+slug).officialPage,Object.freeze({src:prefix+file,runtimeSeconds,resolution:'1080p'})
]));
exactNasaPairs.set('https://svs.gsfc.nasa.gov/4616/',Object.freeze({src:'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004600/a004616/SeaIceAgeComp_noArrows_4k_rev1_1080p30.webm',runtimeSeconds:208.7,resolution:'1080p'}));
// Roman mezzanine B-roll remains reference-only: recognizable people/likeness review required.
const slug=/^[a-z0-9][a-z0-9-]{0,95}$/;
const safeText=(t,max)=>typeof t==='string'&&t.trim().length>0&&t.length<=max&&!/[\u0000-\u001f\u007f]/.test(t);
const keys=(obj,required,optional=[])=>obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&required.every(k=>Object.hasOwn(obj,k))&&Object.keys(obj).every(k=>required.includes(k)||optional.includes(k));
const exactDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
function safeURL(input){
 if(typeof input!=='string'||input.length>1000||!/^https:\/\//.test(input)||/[\\\u0000-\u0020\u007f]/.test(input)||/%(?:2f|5c|2e|00|25)/i.test(input))return null;
 let u;try{u=new URL(input);}catch{return null;}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||u.href!==input||u.pathname==='/'||u.pathname.includes('//'))return null;
 let p;try{p=decodeURIComponent(u.pathname);}catch{return null;}
 if(p.split('/').some(x=>x==='.'||x==='..')||/[\\\u0000-\u001f\u007f]/.test(p))return null;
 return u;
}
export function isOfficialSource(input){
 const u=safeURL(input);if(!u||!hosts.has(u.hostname))return false;
 const p=u.pathname;
 switch(u.hostname){
  case 'archive.org':case 'www.archive.org':return /^\/details\/[A-Za-z0-9][A-Za-z0-9_.-]{0,127}\/?$/.test(p)&&!p.includes('..');
  case 'science.nasa.gov':return /^\/svs\/[a-z0-9-]+\/$/.test(p);
  case 'svs.gsfc.nasa.gov':return /^\/(?:4616|14948)\/$/.test(p);
  case 'studio.blender.org':return /^\/(?:projects|films)\/[a-z0-9-]+(?:\/pages\/[a-z0-9-]+)?\/$/.test(p);
  case 'commons.wikimedia.org':return /^\/wiki\/(?:File:|Commons:).+/.test(p);
  case 'loc.gov':case 'www.loc.gov':return p==='/free-to-use/public-domain-films-from-the-national-film-registry/'||/^\/(?:item|collections|resource|programs)\/.+/.test(p);
  case 'ocw.mit.edu':return /^\/courses\/.+/.test(p);
  case 'openstax.org':case 'www.openstax.org':return /^\/(?:books|details)\/.+/.test(p);
  case 'gutenberg.org':case 'www.gutenberg.org':return /^\/(?:ebooks|policy)\/.+/.test(p);
  default:return /^\/[A-Za-z0-9][A-Za-z0-9_.%/-]*\/?$/.test(p)&&!p.includes('..');
 }
}
export function isReviewedNasaMedia(input){
 const u=safeURL(input);if(!u)return false;
 const path=u.pathname;
 if(!/\.(?:mp4|webm)$/i.test(path)||!/^\/[A-Za-z0-9._%/-]+$/.test(path)||path.includes('..'))return false;
 return (u.hostname==='assets.science.nasa.gov'&&path.startsWith('/content/dam/science/cds/svs/'))||(u.hostname==='svs.gsfc.nasa.gov'&&path.startsWith('/vis/'));
}
const posterPath=/^\/universe\/open-catalog\/assets\/[a-z0-9][a-z0-9-]{0,95}\.(?:webp|jpg|png)$/;
const videoPath=/^\/universe\/open-catalog\/media\/[a-z0-9][a-z0-9-]{0,95}\.(?:mp4|webm)$/;
const captionPath=/^\/universe\/open-catalog\/media\/[a-z0-9][a-z0-9-]{0,95}\.vtt$/;
const kinds=new Set(['film','animation','education','documentary','visualization']);
function ensure(condition,message){if(!condition)throw Error('Reviewed catalog rejected: '+message);}
export function validateReviewedCatalog(manifest){
 ensure(keys(manifest,['schema','entries'])&&manifest.schema===REVIEWED_CATALOG_SCHEMA&&Array.isArray(manifest.entries)&&manifest.entries.length<=500,'unsupported manifest schema');
 const ids=new Set();
 for(const e of manifest.entries){
  ensure(keys(e,['id','title','kind','description','officialPage','rights'],['year','poster','runtimeSeconds','playback']),'invalid entry fields');
  ensure(typeof e.id==='string'&&slug.test(e.id)&&!ids.has(e.id),'duplicate or invalid title ID');ids.add(e.id);
  ensure(safeText(e.title,200)&&kinds.has(e.kind)&&safeText(e.description,1000)&&isOfficialSource(e.officialPage),'missing or invalid title/source metadata');
  ensure(e.year===undefined||(Number.isInteger(e.year)&&e.year>=1888&&e.year<=2100),'invalid year');
  const r=e.rights;
  ensure(keys(r,['status','basis','attribution','sourceUrl','reviewedAt'])&&['verified-public-domain','verified-licensed'].includes(r.status)&&safeText(r.basis,1000)&&safeText(r.attribution,500)&&isOfficialSource(r.sourceUrl)&&exactDate(r.reviewedAt),'rights review evidence required');
  if(e.poster!==undefined)ensure(typeof e.poster==='string'&&posterPath.test(e.poster),'poster must be separately reviewed local artwork');
  const hasRuntime=typeof e.runtimeSeconds==='number'&&Number.isFinite(e.runtimeSeconds)&&e.runtimeSeconds>0&&e.runtimeSeconds<=43200;
  ensure(e.runtimeSeconds===undefined||hasRuntime,'invalid runtime');
  if(e.playback===undefined)continue; // official reference only: no stream claim
  const p=e.playback;
  ensure(e.runtimeSeconds>=600&&p.type==='reviewed-remote-silent-video'&&p.resolution==='1080p','screening playback requires reviewed 10-minute HD source');
  ensure(keys(p,['type','src','verifiedSilent'],['captions','resolution'])&&p.verifiedSilent===true&&hasRuntime&&typeof p.src==='string','verified silent playback and measured runtime required');
  if(p.resolution!==undefined)ensure(p.resolution==='1080p','invalid reviewed resolution');
  if(p.captions!==undefined)ensure(typeof p.captions==='string'&&captionPath.test(p.captions),'caption must be local');
  if(p.type==='local-silent-video')ensure(videoPath.test(p.src),'local reviewed video only');
  else if(p.type==='reviewed-remote-silent-video'){
   const pair=exactNasaPairs.get(e.officialPage);
   ensure(pair?.src===p.src&&pair.runtimeSeconds===e.runtimeSeconds&&(p.resolution===undefined||p.resolution===pair.resolution)&&r.sourceUrl==='https://science.nasa.gov/svs/svs-faq/'&&isReviewedNasaMedia(p.src),'remote media must match an independently measured NASA video-only pair');
  }
  else ensure(false,'unsupported playback type');
 }
 return manifest;
}
