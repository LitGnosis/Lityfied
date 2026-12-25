/* Reusable adult-only client for a future verified account UI. Does not read
 * localStorage, watch events, journal text, push permissions, or send on import. */
const ROOT='/adult/api/cloud-sync/';
export function createCloudSyncClient({fetcher=globalThis.fetch,uuid=()=>globalThis.crypto.randomUUID()}={}){
 let state=null,closed=false;const controller=new AbortController();
 async function request(action,body){if(closed)throw Error('Sync closed');const pending=new AbortController(),cancel=()=>pending.abort();controller.signal.addEventListener('abort',cancel,{once:true});const timeout=setTimeout(cancel,12000);try{const r=await fetcher(ROOT+action,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',signal:pending.signal,...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});const value=await r.json();if(closed||pending.signal.aborted)throw Error('Sync closed or unavailable');if(r.status===401||r.status===503){state=null;throw Error('Cloud sync unavailable');}if(!r.ok)return {ok:false,status:r.status,value};return {ok:true,status:r.status,value};}finally{clearTimeout(timeout);controller.signal.removeEventListener('abort',cancel);}}
 async function refresh(){const out=await request('state');state=out.ok?out.value:null;return out;}
 function requireState(){if(!state)throw Error('Refresh private state first');return state;}
 async function consent(enable){if(typeof enable!=='boolean')throw TypeError('Explicit consent required');const current=requireState();const out=await request('consent',{generation:current.generation,enable});if(out.ok||out.status===409)await refresh();return out;}
 async function update(operation,item,value,startAt=null,event=uuid()){
  const current=requireState();if(current.opted_in!==true)throw Error('Explicit consent required');let previous;
  if(operation==='watchlist')previous=current.watchlist.find(x=>x.item_slug===item);
  else if(operation==='reminder')previous=current.reminders.find(x=>x.channel_id===item&&x.start_ms===startAt);
  else if(operation==='shards')previous=current.passport_shards.find(x=>x.game_slug===item);
  else previous=current.reflection_days.find(x=>String(x.day_number)===item);
  const out=await request('mutate',{operation,item,startAt,value,generation:current.generation,revision:previous?.revision??0,event});if(out.ok||out.status===409)await refresh();return out;
 }
 const boolean=x=>{if(typeof x!=='boolean')throw TypeError('Explicit boolean required');return x?1:0;};
 return Object.freeze({status:()=>request('status'),refresh,consent,
  watchlist:(slug,wanted)=>update('watchlist',slug,boolean(wanted)),
  reminder:(channel,startMs,wanted)=>update('reminder',channel,boolean(wanted),startMs),
  shards:(game,count)=>{if(!Number.isInteger(count)||count<0||count>1e9)throw TypeError('Invalid private local shard count');return update('shards',game,count);},
  reflectionDay:(day,completed)=>{if(!Number.isInteger(day)||day<1||day>30)throw TypeError('Day 1–30 required');return update('reflection',String(day),boolean(completed));},
  close:()=>{closed=true;state=null;controller.abort();}
 });
}
