import { createHmac } from 'node:crypto';
export const MAX_BYTES=4096;
export const ORIGIN='https://lityfied.com';
export function normalize(v: unknown){
 if(!v||typeof v!=='object'||Array.isArray(v))return null;
 const q=v as Record<string,unknown>;
 if(q.adultRepresentative!==true||q.consent!==true||q.website!==''||
 !['licensing','wholesale','events','guild'].includes(String(q.kind)))return null;
 function clean(x:unknown,max:number,min=1){
  if(typeof x!=='string')return '';
  const s=x.trim().normalize('NFC');
  return s.length>=min&&s.length<=max&&!/[\u0000-\u001f\u007f]/u.test(s)?s:'';
 }
 const email=clean(q.email,254).toLowerCase(), organization=clean(q.organization,120),
 details=clean(q.details,750,15), country=clean(q.country,2).toUpperCase();
 if(!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u.test(email)||!organization||!details||!/^[A-Z]{2}$/.test(country))return null;
 if(/(?:https?:\/\/|www\.|\d{13,})/i.test(details))return null;
 return {kind:String(q.kind),email,organization,details,country};
}
const ACK_LOCALES=new Set(['en','es','pt','fr','hi','ar']);
export function acknowledgmentChoice(v:unknown,email:string){
 if(!v||typeof v!=='object'||Array.isArray(v))return null;
 const q=v as Record<string,unknown>;
 const requested=q.acknowledgmentRequested, locale=q.acknowledgmentLocale;
 if((requested===undefined||requested===false)&&locale===undefined)return {requested:false,locale:null} as const;
 if(requested!==true||typeof locale!=='string'||!ACK_LOCALES.has(locale)||
    !/^[A-Za-z0-9!#$%&*+=?^_`{|}~.\/-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email))return null;
 return {requested:true,locale} as const;
}
export function fingerprint(key:string,v:NonNullable<ReturnType<typeof normalize>>){
 return createHmac('sha256',key).update(JSON.stringify(v)).digest('hex');
}
export async function readLimited(req:Request){
 if(!req.body)return null;
 const r=req.body.getReader(), blocks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await r.read();if(done)break;size+=value.byteLength;
 if(size>MAX_BYTES){await r.cancel();return null;}blocks.push(value);}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(blocks)));
 }catch{return null;}finally{r.releaseLock();}
}
