/* Local planning only: no network ad fetch, executable creatives, storage or tracking. */
(function(){'use strict';
const MAX_VAST_BYTES=256*1024;
const MEDIA=Object.freeze({
  program:Object.freeze({title:'The Borrowed Door',src:'/universe/the-borrowed-door.mp4',captions:'/universe/the-borrowed-door-en.vtt',seconds:34}),
  promo:Object.freeze({title:'Lityfied Studio Ident',src:'/universe/lityfied-studio-ident.mp4',captions:'/universe/lityfied-studio-ident-en.vtt',seconds:19.008})
});
function clean(value,max=180){return typeof value==='string'?value.trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max):'';}
function publicHttps(value){
 if(typeof value!=='string'||value.length>2048)return null;
 try{const u=new URL(value.trim()),h=u.hostname.toLowerCase();if(u.protocol!=='https:'||u.username||u.password||u.port||!h.includes('.')||h.endsWith('.')||/^[\d.]+$/.test(h)||h.includes(':')||/\.(?:local|internal|localhost|test|invalid|example|onion|home|lan|arpa)$/.test(h)||/(^|\.)(?:localhost|localtest|nip|sslip)\./.test(h))return null;for(const k of u.searchParams.keys())if(/(?:token|secret|password|signature|api.?key|authorization|credential)/i.test(k))return null;if(u.hash)return null;return u.href;}catch{return null;}
}
function validatePlan(raw){
 const title=clean(raw.title,100),org=clean(raw.organization,100),placement=raw.placement,channel=raw.channel,cap=Number(raw.cap);
 if(!title||!org||!['pre-roll','mid-roll'].includes(placement)||!['prime','mindset'].includes(channel)||!Number.isInteger(cap)||cap<1||cap>3)throw new TypeError('Enter a campaign, organization, placement and a cap of 1–3.');
 if(!raw.ownerConsent)throw new TypeError('Confirm ownership and permission to propose these assets.');
 const cta=raw.cta?publicHttps(raw.cta):null,tag=raw.tag?publicHttps(raw.tag):null;
 if((raw.cta&&!cta)||(raw.tag&&!tag))throw new TypeError('Only public HTTPS references without credentials or local addresses are accepted.');
 return Object.freeze({schema:'lityfied-sponsor-proposal/v1',status:'draft-review-required',title,organization:org,channel,placement,frequencyCapPerPreviewSession:cap,cta,proposedVastTag:tag,rightsDeclaration:true,adultOnly:true,inventoryReserved:false,publicDelivery:false,reporting:'local preview only; no paid impressions or completion reporting'});
}
function duration(s){const m=/^(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(s.trim());if(!m||+m[2]>59||+m[3]>59)return null;const n=+m[1]*3600+ +m[2]*60+ +m[3]+Number('0.'+(m[4]||'0'));return n>0&&n<=120?n:null;}
// Review-only subset, deliberately not an IAB schema validator or ad server. Never resolve a URL.
const APPROVED_MP4='https://lityfied.com'+MEDIA.promo.src;
const MACROS=new Set(['CACHEBUSTING','RANDOM','TIMESTAMP','ERRORCODE','CONTENTPLAYHEAD','ASSETURI','ADPLAYHEAD','MEDIAPLAYHEAD','PLAYHEAD','BREAKPOSITION','CONTENTID','SERVERSIDE','LIMITADTRACKING','GDPR','GDPRCONSENT','USPRIVACY','GPP','GPPSID','APPBUNDLE','DEVICEIP','DEVICEUA','PLAYERSTATE','IFA','IFATYPE','OMIDPARTNER','VERIFICATIONVENDORS','VASTVERSIONS','APIFRAMEWORKS','CLIENTUA']);
const URL_ELEMENTS=new Set(['Impression','Error','Tracking','ClickThrough','ClickTracking','CustomClick','MediaFile','Mezzanine','Viewable','NotViewable','ViewUndetermined']);
const BLOCKED_ELEMENTS=new Set(['Wrapper','VASTAdTagURI','VASTAdTagURL','AdVerifications','Verification','JavaScriptResource','ExecutableResource','InteractiveCreativeFile','AdParameters','HTMLResource','IFrameResource','StaticResource','NonLinearAds','CompanionAds','Icons','Extensions','Extension']);
const ELEMENTS=new Set(['VAST','Ad','InLine','AdSystem','AdTitle','Description','Advertiser','Category','Pricing','Survey','AdServingId','UniversalAdId','Impression','Error','Creatives','Creative','Linear','Duration','TrackingEvents','Tracking','VideoClicks','ClickThrough','ClickTracking','CustomClick','MediaFiles','MediaFile','Mezzanine','ViewableImpression','Viewable','NotViewable','ViewUndetermined','Expires']);
const ATMOST_ONE=new Set(['AdSystem','AdTitle','Description','Advertiser','AdServingId','Creatives','Linear','Duration','TrackingEvents','VideoClicks','ClickThrough','MediaFiles','ViewableImpression','Expires']);
const PARENTS={Ad:['VAST'],InLine:['Ad'],AdSystem:['InLine'],AdTitle:['InLine'],Description:['InLine'],Advertiser:['InLine'],Category:['InLine'],Pricing:['InLine'],Survey:['InLine'],AdServingId:['InLine'],UniversalAdId:['Creative'],Impression:['InLine'],Error:['VAST','InLine'],Creatives:['InLine'],Creative:['Creatives'],Linear:['Creative'],Duration:['Linear'],TrackingEvents:['Linear'],Tracking:['TrackingEvents'],VideoClicks:['Linear'],ClickThrough:['VideoClicks'],ClickTracking:['VideoClicks'],CustomClick:['VideoClicks'],MediaFiles:['Linear'],MediaFile:['MediaFiles'],Mezzanine:['MediaFiles'],ViewableImpression:['InLine'],Viewable:['ViewableImpression'],NotViewable:['ViewableImpression'],ViewUndetermined:['ViewableImpression'],Expires:['InLine']};
function children(node,name){return Array.from(node.children||[]).filter(x=>x.localName===name);}
function one(node,name){const xs=children(node,name);if(xs.length>1)throw new TypeError('Duplicate '+name+' is not permitted.');return xs[0]||null;}
function reviewUri(raw,allowMacros){
 const text=raw.trim();if(!text||text.length>2048||/[\\\u0000-\u0020\u007f]/.test(text))throw new TypeError('Invalid URL reference.');
 // URI templates are only classified; never expanded into a network request. Brackets in authority are forbidden.
 const authority=/^https:\/\/([^/?#]+)/i.exec(text)?.[1]||'';
 if(!authority||/[\[\]%]/.test(authority))throw new TypeError('URL must use a literal public HTTPS host.');
 const macros=[];let check=text.replace(/\[([A-Z][A-Z0-9_]{1,40})\]/g,(_,k)=>{if(!allowMacros||!MACROS.has(k))throw new TypeError('Unsupported or disallowed VAST macro.');macros.push(k);return 'VASTREVIEW';});
 if(/[\[\]]|%5[bBdD]|%25(?:5[bBdD])/i.test(check))throw new TypeError('Malformed or encoded VAST macro.');
 const safe=publicHttps(check);if(!safe)throw new TypeError('Every URL reference must be public HTTPS without credentials, fragments, or local addresses.');
 const u=new URL(safe);return {origin:u.origin,macros:[...new Set(macros)],approved:!macros.length&&safe===APPROVED_MP4&&text===APPROVED_MP4};
}
// Pure, explicit-value dry run; caller must never use this string as a request or DOM URL.
function dryRunMacros(template,values){
 const input=reviewUri(template,true);if(!input.macros.length)throw new TypeError('No supported dry-run macros.');
 const checks={CACHEBUSTING:x=>typeof x==='string'&&/^[0-9]{8}$/.test(x),TIMESTAMP:x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x,CONTENTPLAYHEAD:x=>typeof x==='string'&&/^\d{2}:[0-5]\d:[0-5]\d\.\d{3}$/.test(x),ERRORCODE:x=>typeof x==='string'&&/^[1-9][0-9]{2}$/.test(x)};
 for(const k of input.macros)if(!Object.hasOwn(checks,k)||!Object.hasOwn(values||{},k)||!checks[k](values[k]))throw new TypeError('Unsupported or invalid explicit dry-run macro value.');
 const result=template.trim().replace(/\[([A-Z][A-Z0-9_]{1,40})\]/g,(_,k)=>encodeURIComponent(values[k]));if(!publicHttps(result)||/[\[\]]/.test(result))throw new TypeError('Unsafe or unresolved dry-run URL.');
 return Object.freeze({status:'dry-run-only',url:result,networkRequests:0});
}
function inspectVast(xml,Parser){
 if(typeof xml!=='string'||new TextEncoder().encode(xml).length>MAX_VAST_BYTES||/<!DOCTYPE|<!ENTITY/i.test(xml)||/<\?/.test(xml.replace(/^\uFEFF?\s*<\?xml\s+version=["']1\.0["'](?:\s+encoding=["']UTF-8["'])?(?:\s+standalone=["'](?:yes|no)["'])?\s*\?>/i,'')))throw new TypeError('XML exceeds 256 KB or contains forbidden declarations.');
 const doc=new Parser().parseFromString(xml,'application/xml'),root=doc.documentElement;
 if(!root||root.localName!=='VAST'||root.namespaceURI||doc.getElementsByTagName('parsererror').length||! /^(?:3\.0|4\.[0-3])$/.test(root.getAttribute('version')||''))throw new TypeError('Use well-formed VAST 4.0–4.3 or legacy VAST 3.0 XML.');
 const all=Array.from(root.querySelectorAll('*'));if(all.length>500)throw new TypeError('Too many XML elements.');
 const refs=new Map();
 for(const el of [root,...all]){
  const name=el.localName;let depth=0;for(let p=el.parentElement;p;p=p.parentElement)if(++depth>12)throw new TypeError('Too deeply nested XML.');
  if(el.namespaceURI||el.prefix||Array.from(el.attributes).some(x=>x.namespaceURI||/^on/i.test(x.name)))throw new TypeError('Namespaces and executable attributes are not supported.');
  if(BLOCKED_ELEMENTS.has(name))throw new TypeError('Unsupported wrapper, executable or external creative: '+name+'.');
  if(!ELEMENTS.has(name)||(el!==root&&!PARENTS[name]?.includes(el.parentElement?.localName)))throw new TypeError('Unsupported or misplaced VAST element: '+name+'.');
  for(const n of ATMOST_ONE)if(children(el,n).length>1)throw new TypeError('Duplicate '+n+' is not permitted.');
  if(URL_ELEMENTS.has(name)||name==='Survey'){
   if(el.children.length)throw new TypeError('URL references must contain plain text.');
   if(name==='MediaFile'&&(el.getAttribute('apiFramework')))throw new TypeError('Executable media frameworks are not supported.');
   refs.set(el,reviewUri(el.textContent,name!=='MediaFile'&&name!=='Mezzanine'));
  }
 }
 const ads=children(root,'Ad');if(!ads.length||ads.length>10)throw new TypeError('Include 1–10 inline ads.');
 const ids=new Set(),seqs=new Set();
 const rows=ads.map((ad,i)=>{
  const id=ad.getAttribute('id');if(id&&(id.length>100||ids.has(id)))throw new TypeError('Duplicate or invalid ad ID.');if(id)ids.add(id);
  const seqValue=ad.getAttribute('sequence'),sequence=seqValue===null?i+1:Number(seqValue);if(seqValue!==null&&!/^[1-9][0-9]?$/.test(seqValue)||!Number.isInteger(sequence)||sequence<1||sequence>10||seqs.has(sequence))throw new TypeError('Invalid or duplicate ad sequence.');seqs.add(sequence);
  const inline=one(ad,'InLine');if(!inline)throw new TypeError('Only inline VAST review is supported.');
  const title=clean(one(inline,'AdTitle')?.textContent||'Untitled creative',100);
  const creativeList=one(inline,'Creatives'),creatives=creativeList?children(creativeList,'Creative'):[];
  let media=[],length=null,tracking=0,clicks=0;const macros=new Set();
  for(const el of inline.querySelectorAll('*')){const r=refs.get(el);if(r)for(const k of r.macros)macros.add(k);if(['ClickThrough','ClickTracking','CustomClick'].includes(el.localName))clicks++;if(el.localName==='Tracking'){if(!/^[A-Za-z][A-Za-z0-9_-]{0,49}$/.test(el.getAttribute('event')||''))throw new TypeError('Invalid tracking event name.');tracking++;}}
  for(const c of creatives){const lin=one(c,'Linear');if(!lin)continue;const d=duration(one(lin,'Duration')?.textContent||'');if(d===null||d<1)throw new TypeError('Linear duration must be valid and 1–120 seconds.');if(length!==null&&length!==d)throw new TypeError('Conflicting durations require separate review.');length=d;
   const files=one(lin,'MediaFiles');if(files)for(const f of children(files,'MediaFile')){
    const ref=refs.get(f);if(f.getAttribute('type')!=='video/mp4'||f.getAttribute('delivery')!=='progressive')continue;
    const w=Number(f.getAttribute('width')),h=Number(f.getAttribute('height'));if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>4096||h>4096)throw new TypeError('Invalid MP4 dimensions.');
    const known=ref.approved&&w===1280&&h===720&&Math.abs(d-MEDIA.promo.seconds)<0.001;
    // External URLs may contain opaque access identifiers; export only origin and inert metadata.
    media.push({origin:ref.origin,width:w,height:h,knownFirstPartyPreview:known});
   }
  }
  if(length===null||!media.length)throw new TypeError('A playable-format inline linear progressive MP4 reference is required; media itself is not fetched or verified.');
  return {title,sequence,durationSeconds:length,media,trackingEvents:tracking,impressionReferences:children(inline,'Impression').length,clickReferences:clicks,interactiveReferences:0,macroNames:[...macros].sort(),localPreviewEligible:media.some(x=>x.knownFirstPartyPreview),deliveryAuthorized:false,review:'Unverified proposal. Tracking and interactive assets are never executed.'};
 });
 return Object.freeze({format:'VAST '+root.getAttribute('version'),status:'metadata-review-only',ads:rows,networkRequests:0,publicImpressions:0,deliveryAuthorized:false});
}
function newPreview(cap){if(!Number.isInteger(cap)||cap<1||cap>3)throw new TypeError('Bad preview cap');let starts=0,completions=0,active=false;return Object.freeze({canInsert:()=>starts<cap,start:()=>{if(starts>=cap)return false;starts++;active=true;return true;},complete:()=>{if(active){completions++;active=false;}},abandon:()=>{active=false;},summary:()=>({previewStarts:starts,previewCompletions:completions,cap,publicImpressions:0})});}
function previewCoverage(ranges,seconds){let total=0,last=0;for(let i=0;i<ranges.length;i++){const a=Math.max(0,Math.min(seconds,ranges.start(i))),b=Math.max(a,Math.min(seconds,ranges.end(i)));if(Number.isFinite(a)&&Number.isFinite(b)){total+=Math.max(0,b-Math.max(last,a));last=Math.max(last,b);}}return Math.min(1,total/seconds);}
const api=Object.freeze({MAX_VAST_BYTES,MEDIA,publicHttps,validatePlan,inspectVast,dryRunMacros,newPreview,previewCoverage});
if(typeof module==='object'&&module.exports)module.exports=api;else window.LityfiedSponsorCampaign=api;
})();
