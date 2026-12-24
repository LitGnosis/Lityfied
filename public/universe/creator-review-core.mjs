export const MAX_ASSETS=30, MAX_CTAS=6;
export const formats=['Film / documentary','Animation / comic','Podcast / audio','HTML5 game','Book / written work','Other original work'];
export const stages=['Concept','In production','Finished private review','Previously released'];
export const assetKinds=['Script / story','Artwork / character','Video / photography','Voice / likeness','Audio / music','Code / game','Font / stock / other'];
export const sources=['Creator-owned','Third-party licensed','Public domain (documented)','AI-assisted','Not yet determined'];
export const statuses=['Evidence available','Evidence missing','Unresolved / restricted'];
export const ctaKinds=['Merchandise','Course / resource','Tip / support','Sponsor / advertisement'];
export function clean(v,max=160){
  if(typeof v!=='string'||v.length>max||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v)) throw Error('Use short, plain text without control characters.');
  return v.trim().normalize('NFC');
}
function required(v,max){const t=clean(v,max);if(!t)throw Error('Complete the required fields.');return t}
function choice(v,allowed){if(!allowed.includes(v))throw Error('Choose a listed value.');return v}
export function publicUrl(value){
 const raw=required(value,512);
 if(/[^\x21-\x7e]|[\\]/u.test(raw)||!raw.startsWith('https://'))throw Error('Use an HTTPS public URL without spaces.');
 let u;try{u=new URL(raw)}catch{throw Error('Use a complete HTTPS URL.')}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||!/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(u.hostname)||/(?:^|\.)(localhost|local|internal|lan|test|invalid|onion|home|arpa|example)$/i.test(u.hostname))throw Error('Use a public HTTPS domain with no IP, credentials, token, query, fragment or port.');
 return u.href;
}
export function asset(raw){
 if(!raw||typeof raw!=='object')throw Error('Invalid asset.');
 return {name:required(raw.name,100),kind:choice(raw.kind,assetKinds),source:choice(raw.source,sources),status:choice(raw.status,statuses),evidence:clean(raw.evidence??'',180)};
}
export function cta(raw){
 if(!raw||typeof raw!=='object')throw Error('Invalid CTA.');
 return {label:required(raw.label,80),kind:choice(raw.kind,ctaKinds),url:publicUrl(raw.url),disclosure:required(raw.disclosure,160),creatorAttestsControl:raw.creatorAttestsControl===true,reviewStatus:'NOT VERIFIED — REVIEW ONLY'};
}
export function buildPacket(raw){
 if(!raw||typeof raw!=='object'||!Array.isArray(raw.assets)||raw.assets.length<1||raw.assets.length>MAX_ASSETS||!Array.isArray(raw.ctas)||raw.ctas.length>MAX_CTAS)throw Error('Include 1–30 rights entries and at most 6 CTA proposals.');
 if(raw.adult!==true||raw.reviewOnly!==true)throw Error('Confirm adult representative and review-only conditions.');
 const details={creator:required(raw.creator,100),region:required(raw.region,80),title:required(raw.title,120),format:choice(raw.format,formats),stage:choice(raw.stage,stages),concept:required(raw.concept,500),portfolio:raw.portfolio?publicUrl(raw.portfolio):'',requestedUse:required(raw.requestedUse,180),territory:required(raw.territory,100),term:required(raw.term,80),ai:choice(raw.ai,['No','Yes','Unknown']),likeness:choice(raw.likeness,['No identifiable third-party person','Documented consent available','Consent missing / unknown']),moderation:choice(raw.moderation,['Creator self-review completed','Needs review'])};
 const assets=raw.assets.map(asset),ctas=raw.ctas.map(cta),gaps=[];
 const openAssets=assets.filter(a=>a.status!=='Evidence available'||!a.evidence||a.source==='Not yet determined');
 if(openAssets.length)gaps.push(openAssets.length+' asset entry/entries require evidence or clearance.');
 if(details.ai==='Unknown'||(details.ai==='Yes'&&!assets.some(a=>a.source==='AI-assisted'&&a.status==='Evidence available'&&a.evidence))|| (details.ai==='No'&&assets.some(a=>a.source==='AI-assisted')))gaps.push('AI use / model and output rights documentation requires clarification.');
 if(details.likeness==='Consent missing / unknown')gaps.push('Voice or likeness consent requires review.');
 if(details.likeness==='Documented consent available'&&!assets.some(a=>a.kind==='Voice / likeness'&&a.status==='Evidence available'&&a.evidence))gaps.push('Add a voice / likeness evidence entry before review.');
 if(details.moderation!=='Creator self-review completed')gaps.push('Creator content-safety self-review is incomplete.');
 if(ctas.some(c=>!c.creatorAttestsControl))gaps.push('CTA ownership or permission attestation is incomplete.');
 return {schema:'lityfied-creator-review/v1',status:'private-review-draft',readiness:gaps.length?'Needs clarification':'Prepared for human review — not approved',gaps,details,assets,ctas,requiredStudioReview:['Identity and creator authority','Chain of title and asset evidence','Content safety and age suitability','AI model, voice, music and likeness rights','Territory, term and deliverables','CTA ownership, destination safety, price and advertising disclosure','Written agreement and independently verified commercial terms'],disclaimer:'Self-reported draft only. No rights cleared, submission received, publication, compensation, advertising, payment, binding offer or license granted.'};
}
export function asText(packet){
 const d=packet.details;
 return ['LITYFIED | PRIVATE CREATOR REVIEW PACKET',packet.readiness,packet.disclaimer,'','CREATOR AND PROJECT',...Object.entries(d).map(([k,v])=>k+': '+(v||'Not provided')),'','RIGHTS REGISTER',...packet.assets.map(a=>[a.name,a.kind,a.source,a.status,a.evidence||'No evidence note'].join(' | ')),'','CTA PROPOSALS (NOT VERIFIED; NOT PUBLISHED)',...packet.ctas.map(c=>[c.kind,c.label,c.url,c.disclosure,c.creatorAttestsControl?'Permission self-attested':'Permission not attested'].join(' | ')), '', 'OPEN ISSUES',...(packet.gaps.length?packet.gaps:['No missing self-reported fields. Human review required.']),'','REVIEW REQUIRED',...packet.requiredStudioReview.map(x=>'- '+x)].join('\n');
}
