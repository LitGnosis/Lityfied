export const BRAND='lityfied-brand-kit/v1', CAMPAIGN='lityfied-campaign-draft/v1';
export const MAX_FILE=65536;
function clean(v,n,required=false){if(typeof v!=='string'||v.length>n||/[<>\u0000-\u0008\u000b-\u001f\u007f]/.test(v)||required&&!v.trim())throw Error('Use plain text within the indicated limits (no markup or control characters).');return v.trim();}
export function publicLabel(value=''){
 const text=clean(value,2048);if(!text)return '';
 let u;try{u=new URL(text);}catch{throw Error('Use a complete HTTPS or HTTP public URL.');}
 if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||!u.hostname.includes('.')||!/[a-z]/i.test(u.hostname)||u.hostname==='localhost'||/\.(local|localhost|internal|test|invalid)$/i.test(u.hostname)||u.search||u.hash)throw Error('Use a public HTTP(S) URL label, without credentials, port, query or fragment.');
 return u.href;
}
const color=(v)=>{const t=clean(v,7);if(t&&!/^#[0-9a-f]{6}$/i.test(t))throw Error('Colors must be six-digit hex codes, e.g. #D4AF37.');return t.toUpperCase();};
export function normalizeBrand(raw){
 if(!raw||raw.schema!==BRAND||!Array.isArray(raw.facts)||raw.facts.length>8)throw Error('Invalid brand kit (maximum 8 approved facts).');
 return {schema:BRAND,name:clean(raw.name,120,true),primary:color(raw.primary??''),secondary:color(raw.secondary??''),tagline:clean(raw.tagline??'',200),audience:clean(raw.audience??'',300,true),facts:raw.facts.map(x=>clean(x,300,true))};
}
export function parseMetadata(raw){
 const input=clean(typeof raw==='string'?raw.replace(/\r\n?/g,'\n'):raw,8000,true); const result={title:'',description:'',url:''},seen=new Set();
 const map={'og:title':'title','title':'title','og:description':'description','description':'description','og:url':'url','url':'url'};
 for(const line of input.split('\n')){
  if(!line.trim())continue;
  const m=/^(og:title|og:description|og:url|title|description|url)\s*:\s*(.*)$/i.exec(line);
  if(!m)throw Error('Paste only labeled text lines: og:title, og:description, og:url. HTML and other fields are not accepted.');
  const field=map[m[1].toLowerCase()];
  if(seen.has(field))throw Error('Duplicate metadata field.');seen.add(field);
  result[field]=field==='url'?publicLabel(m[2]):clean(m[2],field==='title'?160:600);
 }
 if(!seen.size)throw Error('No metadata fields found.');
 return result;
}
export function normalizeProduct(raw){
 const price=clean(raw.price??'',60);if(price&&!/^(?:[A-Z]{3} [0-9]{1,7}(?:[.,][0-9]{1,2})?|[0-9]{1,7}(?:[.,][0-9]{1,2})? [A-Z]{3})$/.test(price))throw Error('Optional price must be an explicit current amount/currency such as USD 19.00; no discount or offer claims.');
 return {title:clean(raw.title,160,true),description:clean(raw.description??'',600),url:publicLabel(raw.url??''),price};
}
export function buildCampaign(brandRaw,productRaw,reviewed){
 if(reviewed!==true)throw Error('Review and confirm the supplied facts and permissions before building drafts.');
 const brand=normalizeBrand(brandRaw),product=normalizeProduct(productRaw);
 if(!brand.facts.length)throw Error('Enter at least one approved product fact.');
 const fact=brand.facts[0], second=brand.facts[1]??fact, desc=product.description||fact;
 const cta=product.price?'Learn more. Current supplied price: '+product.price+'. Check availability.':'Learn more about '+product.title+'.';
 const hook=[
 {kind:'Feature-led introduction',text:'Meet '+product.title+' from '+brand.name+'. '+fact},
 {kind:'Audience relevance',text:'For '+brand.audience+': explore '+product.title+'. '+second},
 {kind:'Product story',text:product.title+' — '+desc}
 ].map(h=>({...h,body:brand.facts.join('\n'),cta,shotPrompt:'Show approved product or brand assets only; match the supplied facts. Avoid invented results, scarcity, endorsements or customer imagery. Review every claim before publication.'}));
 return {schema:CAMPAIGN,planningOnly:true,reviewStatus:'User-entered facts reviewed for draft preparation; publication and rights verification still required.',brand,product,hooks:hook};
}
export function readBrand(text){if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_FILE)throw Error('Import limited to 64 KiB.');return normalizeBrand(JSON.parse(text));}
export function validateEditedHooks(raw){
 if(!Array.isArray(raw)||raw.length!==3)throw Error('Exactly three editable ad hooks required.');
 return raw.map(h=>({kind:clean(h.kind,60,true),text:clean(h.text,1000,true),body:clean(h.body,3000),cta:clean(h.cta,500),shotPrompt:clean(h.shotPrompt,500)}));
}
