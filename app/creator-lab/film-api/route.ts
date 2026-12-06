import { NextResponse } from 'next/server';
import { timingSafeEqual, createHmac, randomUUID } from 'node:crypto';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const model='grok-imagine-video-1.5-lite';
const base='https://api.x.ai/v1';
const worker='https://lityfied-ffmpeg-render-preview.onrender.com';
const respond=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store'}});
const ready=()=>Boolean(process.env.XAI_API_KEY && (process.env.LITYFIED_OWNER_TOKEN||'').length>=32);
function authorized(req:Request){
 const secret=process.env.LITYFIED_OWNER_TOKEN||'';
 const input=req.headers.get('authorization')||'';
 const a=Buffer.from(input), b=Buffer.from('Bearer '+secret);
 return secret.length>=32 && a.length===b.length && timingSafeEqual(a,b);
}
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-zA-Z0-9_-]{8,128}$/.test(id);
const videoUrl=(url:unknown):url is string=>{
 if(typeof url!=='string')return false;
 try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='vidgen.x.ai'&&!u.username&&!u.password&&!u.port;}catch{return false;}
};
async function provider(path:string, body?:object){
 const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+process.env.XAI_API_KEY,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw new Error('Grok API returned HTTP '+r.status+'. Check access, credits and model availability. No automatic generation retry.');
 return await r.json();
}
async function poll(id:string){
 const data=await provider('/videos/'+encodeURIComponent(id));
 if(data.status==='done'){
  if(!videoUrl(data.video?.url)||!Number.isFinite(data.video?.duration)||data.video.duration<=0||data.video.duration>15.5)throw new Error('Provider media location or duration could not be verified.');
  return {status:'done',url:data.video.url as string,duration:Number(data.video.duration)};
 }
 return {status:data.status==='failed'||data.status==='expired'?'failed':'pending'};
}
let lastSubmit=0;
export async function GET(){return respond({ok:true,model,ready:ready(),assemblyConfigured:Boolean(process.env.LITYFIED_WORKER_SECRET),mode:'owner-pilot',rates:{'480p':0.02,'720p':0.03},maxSeconds:10,publicGeneration:false})}
export async function POST(req:Request){
 if(!ready())return respond({ok:false,error:'Owner activation required: configure XAI_API_KEY and LITYFIED_OWNER_TOKEN in Render.'},503);
 if(!authorized(req))return respond({ok:false,error:'Owner authorization required.'},401);
 try{
  const raw=await req.text();if(raw.length>12000)return respond({ok:false,error:'Request too large.'},413);
  const b=JSON.parse(raw);
  if(b.action==='submit'){
   const duration=Number(b.duration),resolution=b.resolution;
   if(typeof b.prompt!=='string'||b.prompt.trim().length<8||b.prompt.length>3000||![5,10].includes(duration)||!['480p','720p'].includes(resolution)||b.confirmCost!==true)return respond({ok:false,error:'Choose 5 or 10 seconds, a valid prompt, resolution and confirm estimated cost.'},400);
   if(Date.now()-lastSubmit<15000)return respond({ok:false,error:'Wait before submitting another paid job.'},429);
   lastSubmit=Date.now();
   const data=await provider('/videos/generations',{model,prompt:b.prompt.trim()+'\nCreate audible synchronized dialogue for specified lines, natural scene ambience and appropriate sound effects. Preserve character appearance and screen direction.',duration,resolution,aspect_ratio:'16:9',generate_audio:true});
   if(!validId(data.request_id))throw new Error('Provider did not confirm a request ID. Check billing before retrying.');
   return respond({ok:true,requestId:data.request_id,status:'pending'});
  }
  if(b.action==='poll'&&validId(b.requestId))return respond({ok:true,...await poll(b.requestId)});
  if(b.action==='assemble'){
   const secret=process.env.LITYFIED_WORKER_SECRET||'';
   if(secret.length<32)return respond({ok:false,error:'Assembly authentication is not configured.'},503);
   if(!Array.isArray(b.ids)||b.ids.length!==2||!b.ids.every(validId)||new Set(b.ids).size!==2||!['hd','4k'].includes(b.resolution))return respond({ok:false,error:'Choose two distinct completed scene IDs and HD or 4K output.'},400);
   const clips=await Promise.all(b.ids.map(async(id:string)=>{const p=await poll(id);if(p.status!=='done'||!p.url||!p.duration)throw new Error('Both clips must be complete.');return {url:p.url,durationSeconds:p.duration}}));
   const id='pilot-'+randomUUID();
   const manifest=JSON.stringify({jobId:id,clips,resolution:b.resolution});
   const signature=createHmac('sha256',secret).update(manifest).digest('hex');
   const r=await fetch(worker+'/jobs',{method:'POST',headers:{'Content-Type':'application/json','X-Lityfied-Signature':'sha256='+signature},body:manifest,signal:AbortSignal.timeout(60000),redirect:'error'});
   if(!r.ok)throw new Error('Assembly worker returned HTTP '+r.status);
   return respond({ok:true,jobId:id,status:'queued'});
  }
  if(b.action==='assembly-status'&&validId(b.jobId)){
   const secret=process.env.LITYFIED_WORKER_SECRET||'';
   if(secret.length<32)return respond({ok:false,error:'Assembly not configured.'},503);
   const r=await fetch(worker+'/jobs/'+encodeURIComponent(b.jobId),{headers:{Authorization:'Bearer '+secret},signal:AbortSignal.timeout(60000),redirect:'error',cache:'no-store'});
   if(!r.ok)throw new Error('Assembly status unavailable (HTTP '+r.status+').');
   const job=await r.json();
   if(job.state==='ready'){
    const expires=Math.floor(Date.now()/1000)+900;
    const signature=createHmac('sha256',secret).update('export|'+b.jobId+'|'+expires).digest('hex');
    return respond({ok:true,status:'ready',download:worker+'/jobs/'+b.jobId+'/download?download=1&expires='+expires+'&signature='+signature,result:job.result});
   }
   return respond({ok:true,status:job.state,error:job.state==='failed'?'Assembly failed. Check Render worker logs.':undefined});
  }
  return respond({ok:false,error:'Invalid action.'},400);
 }catch(e){return respond({ok:false,error:e instanceof Error&&/^(Grok API|Provider|Both clips|Assembly)/.test(e.message)?e.message:'Request could not be completed. Check status before retrying a paid submission.'},502);}
}
