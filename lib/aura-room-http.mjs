import {createRoomStore} from './aura-room.mjs';
const LIMIT=1024;
function out(status,body){return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})}
export function createAuraHandler({store=createRoomStore(),enabled=()=>false,allowedOrigin='https://lityfied.com'}={}){
 return async req=>{
  if(!enabled())return out(503,{error:'Online invitation rooms are disabled.'});
  if(req.method!=='POST'||req.headers.get('origin')!==allowedOrigin||!/^application\/json(?:\s*;.*)?$/i.test(req.headers.get('content-type')||''))return out(403,{error:'Same-origin JSON required.'});
  const len=req.headers.get('content-length');if(len&&(!/^\d+$/.test(len)||+len>LIMIT))return out(413,{error:'Request too large.'});
  try{
   const reader=req.body?.getReader();if(!reader)return out(400,{error:'Missing request.'});
   const chunks=[];let n=0;
   for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>LIMIT){await reader.cancel();return out(413,{error:'Request too large.'})}chunks.push(value)}
   const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
   const raw=req.headers.get('authorization')||'',auth=raw.startsWith('Bearer ')?raw.slice(7):'';
   const result=store.handle(data,auth);return out(result.status,result.body);
  }catch{return out(400,{error:'Invalid room request.'})}
 }
}

// Symbol is scoped within one Node process. Do NOT enable on clustered/multi-instance hosting.
const singletonKey=Symbol.for('lityfied.aura-room-store.v1');
export function singletonAuraHandler(options={}){
 const store=globalThis[singletonKey] ||= createRoomStore();
 return createAuraHandler({...options,store});
}
