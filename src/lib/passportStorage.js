/* Adult account integration hook; not imported by family routes or enabled by default.
   Account setup must provide a verified user session and per-row RLS before use. */
export function cloudConfig(env={}){
 try{
  const url=new URL(env.SUPABASE_URL||'');
  if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash)return null;
  const key=env.SUPABASE_ANON_KEY;
  if(typeof key!=='string'||!key.trim()||key.startsWith('sb_secret_'))return null;
  // Legacy JWT keys must explicitly be anon, not service_role.
  if(!key.startsWith('sb_publishable_')){
   const payload=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
   if(payload.role!=='anon')return null;
  }
  return Object.freeze({url:url.origin,key});
 }catch{return null;}
}
export function createPassportCloud({config,getSession,allowed,consented=false,transport=globalThis.fetch}={}){
 if(consented!==true||!config||typeof getSession!=='function'||typeof allowed!=='function'||typeof transport!=='function')return null;
 const validated=cloudConfig({SUPABASE_URL:config.url,SUPABASE_ANON_KEY:config.key}); if(!validated)return null;
 let principal=null;
 async function context(){
  const s=await getSession();
  if(!s||typeof s.accessToken!=='string'||s.accessToken.length<20||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(s.userId))throw Error('Adult session required');
  if(principal&&principal!==s.userId)throw Error('Session changed; reconnect explicitly'); principal=s.userId;
  return {uid:s.userId,headers:{apikey:validated.key,Authorization:'Bearer '+s.accessToken,'Content-Type':'application/json'}};
 }
 const endpoint=validated.url+'/rest/v1/architect_passport_objectives';
 const request=(url,init)=>transport(url,{...init,credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(2500)});
 return Object.freeze({
  async pull(){
   const {uid,headers}=await context();
   const r=await request(endpoint+'?select=objective_id&user_id=eq.'+encodeURIComponent(uid)+'&limit=100',{headers});
   if(!r.ok)throw Error('Cloud sync unavailable');
   const rows=await r.json();if(!Array.isArray(rows)||rows.length>100||!rows.every(x=>allowed(x.objective_id)))throw Error('Invalid objective data');
   return [...new Set(rows.map(x=>x.objective_id))];
  },
  async push(ids){
   if(!Array.isArray(ids)||ids.length>100||!ids.every(allowed))throw Error('Invalid objectives');
   if(!ids.length)return;
   const {uid,headers}=await context();
   const r=await request(endpoint+'?on_conflict=user_id,objective_id',{method:'POST',headers:{...headers,Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify([...new Set(ids)].map(id=>({user_id:uid,objective_id:id})))});
   if(!r.ok)throw Error('Cloud sync unavailable');
  }
 });
}
