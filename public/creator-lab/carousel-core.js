import {validateDesign,inspectImage} from './graphics-workflow-core.js';
export const ASPECTS=['1:1','9:16','16:9'];
export const TYPES=['bold','editorial','modern'];
export const PALETTES=['violet','obsidian','ember','ocean','monochrome'];
const clean=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s);
const blank=()=>({title:'',body:'',cta:''});
export function fresh(){return {schema:'lityfied-campaign-carousel',version:1,brand:'',palette:'violet',type:'bold',aspect:'1:1',direction:'auto',layout:'brand',x:.5,y:.5,zoom:1,darken:.18,slides:Array.from({length:5},blank),photo:null,logo:null};}
export function validateAsset(asset,kind){
 if(asset===null)return null;
 const cap=kind==='photo'?2*1024*1024:512*1024,pixels=kind==='photo'?4000000:1000000;
 if(!asset||!['image/png','image/jpeg','image/webp'].includes(asset.type)||!clean(asset.name,150)||typeof asset.data!=='string'||asset.data.length>Math.ceil(cap/3)*4||!/^[A-Za-z0-9+/]*={0,2}$/.test(asset.data))throw Error('Invalid or oversized local image asset.');
 const raw=Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0));if(!raw.length||raw.length>cap)throw Error('Invalid or oversized local image asset.');
 const header=inspectImage(raw,asset.type,pixels);return {raw,header,type:asset.type};
}
export function normalize(raw,{validateAssets=true}={}){
 if(raw?.schema!=='lityfied-campaign-carousel'||raw.version!==1||!clean(raw.brand,100)||!PALETTES.includes(raw.palette)||!TYPES.includes(raw.type)||!ASPECTS.includes(raw.aspect)||!['auto','ltr','rtl'].includes(raw.direction)||!['brand','poster','thumbnail'].includes(raw.layout)||![raw.x,raw.y,raw.zoom,raw.darken].every(Number.isFinite)||raw.x<0||raw.x>1||raw.y<0||raw.y>1||raw.zoom<1||raw.zoom>1.8||raw.darken<0||raw.darken>.8||!Array.isArray(raw.slides)||raw.slides.length<5||raw.slides.length>7)throw Error('Invalid campaign settings or slide count (5–7).');
 const slides=raw.slides.map(s=>{if(!s||!clean(s.title,160)||!clean(s.body,160)||!clean(s.cta,75))throw Error('Each slide needs bounded title (160), body (160) and CTA (75).');return {title:s.title,body:s.body,cta:s.cta};});
 if(validateAssets){validateAsset(raw.photo,'photo');validateAsset(raw.logo,'logo');}
 const asset=a=>a===null?null:{type:a.type,name:a.name,data:a.data};
 return {schema:raw.schema,version:1,brand:raw.brand,palette:raw.palette,type:raw.type,aspect:raw.aspect,direction:raw.direction,layout:raw.layout,x:raw.x,y:raw.y,zoom:raw.zoom,darken:raw.darken,slides,photo:asset(raw.photo),logo:asset(raw.logo)};
}
export function resizeSlides(project,n){if(!Number.isInteger(n)||n<5||n>7)throw Error('Choose 5–7 slides.');return Array.from({length:n},(_,i)=>project.slides[i]||blank());}
export function design(project,index){const s=project.slides[index];if(!s)throw Error('Select a slide.');return validateDesign({title:s.title,subtitle:[s.body,s.cta].filter(Boolean).join('\n\n'),brand:project.brand,aspect:project.aspect,quality:'base',layout:project.layout,type:project.type,palette:project.palette,direction:project.direction,fit:'cover',zoom:project.zoom,x:project.x,y:project.y,darken:project.darken});}

export function fromDraft(raw){
 const p=fresh();
 if(raw?.schema==='lityfied-brand-kit/v1'){
  if(!clean(raw.name,100))throw Error('Brand name exceeds 100 characters. Shorten it in the brand kit first.');
  p.brand=raw.name;
 }else if(raw?.schema==='lityfied-campaign-draft/v1'){
  if(raw.planningOnly!==true||!clean(raw.brand?.name,100)||!Array.isArray(raw.hooks)||raw.hooks.length!==3)throw Error('Invalid campaign draft.');
  p.brand=raw.brand.name;
  raw.hooks.forEach((h,i)=>{if(!clean(h.text,160)||!clean(h.body,160)||!clean(h.cta,75))throw Error('Draft copy exceeds slide limits. Shorten it in your campaign workspace; nothing was truncated.');p.slides[i]={title:h.text,body:h.body,cta:h.cta};});
 }else throw Error('Unsupported project schema.');
 return p;
}
