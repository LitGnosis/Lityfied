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
function children(node,name){return Array.from(node.children||[]).filter(x=>x.localName===name);}
function one(node,name){return children(node,name)[0]||null;}
function inspectVast(xml,Parser){
 if(typeof xml!=='string'||new TextEncoder().encode(xml).length>MAX_VAST_BYTES||/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(xml))throw new TypeError('XML exceeds 256 KB or contains forbidden declarations.');
 const doc=new Parser().parseFromString(xml,'application/xml'),root=doc.documentElement;
 if(!root||root.localName!=='VAST'||doc.getElementsByTagName('parsererror').length||!/^([34])(?:\.\d+)?$/.test(root.getAttribute('version')||''))throw new TypeError('Use a well-formed VAST 3 or 4 XML document.');
 const ads=children(root,'Ad');if(!ads.length||ads.length>10)throw new TypeError('Include 1–10 inline ads.');
 const rows=ads.map((ad,i)=>{
  if(one(ad,'Wrapper'))throw new TypeError('Wrapper and remote tag resolution require separate privacy review.');
  const inline=one(ad,'InLine');if(!inline)throw new TypeError('Only inline VAST review is supported.');
  const title=clean(one(inline,'AdTitle')?.textContent||'Untitled creative',100);
  const creativeList=one(inline,'Creatives'),creatives=creativeList?children(creativeList,'Creative'):[];
  let media=[],length=null,tracking=0,interactive=0;
  for(const c of creatives){const lin=one(c,'Linear');if(!lin)continue;const d=duration(one(lin,'Duration')?.textContent||'');if(d===null)throw new TypeError('Linear duration must be valid and 1–120 seconds.');if(length!==null&&length!==d)throw new TypeError('Conflicting durations require separate review.');length=d;
   const files=one(lin,'MediaFiles');if(files)for(const f of children(files,'MediaFile')){
    if(f.getAttribute('apiFramework')){interactive++;continue;}
    const u=publicHttps(f.textContent.trim());if(!u)throw new TypeError('Every progressive MP4 media reference must be public HTTPS.');
    if(f.getAttribute('type')!=='video/mp4'||f.getAttribute('delivery')!=='progressive')continue;
    const w=Number(f.getAttribute('width')),h=Number(f.getAttribute('height'));if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>4096||h>4096)throw new TypeError('Invalid MP4 dimensions.');
    media.push({url:u,width:w,height:h});
   }
   tracking+=lin.getElementsByTagName('Tracking').length;interactive+=lin.getElementsByTagName('InteractiveCreativeFile').length;
  }
  if(length===null||!media.length)throw new TypeError('A playable-format inline linear progressive MP4 reference is required; media itself is not fetched or verified.');
  return {title,sequence:Number(ad.getAttribute('sequence'))||i+1,durationSeconds:length,media,trackingEvents:tracking,impressionReferences:children(inline,'Impression').length,interactiveReferences:interactive,review:'Unverified proposal. Tracking and interactive assets are never executed.'};
 });
 return Object.freeze({format:'VAST '+root.getAttribute('version'),status:'metadata-review-only',ads:rows,networkRequests:0});
}
function newPreview(cap){if(!Number.isInteger(cap)||cap<1||cap>3)throw new TypeError('Bad preview cap');let starts=0,completions=0;return Object.freeze({canInsert:()=>starts<cap,start:()=>{if(starts>=cap)return false;starts++;return true;},complete:()=>{if(completions<starts)completions++;},summary:()=>({previewStarts:starts,previewCompletions:completions,cap,publicImpressions:0})});}
const api=Object.freeze({MAX_VAST_BYTES,MEDIA,publicHttps,validatePlan,inspectVast,newPreview});
if(typeof module==='object'&&module.exports)module.exports=api;else window.LityfiedSponsorCampaign=api;
})();
