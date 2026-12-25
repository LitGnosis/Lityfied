export const WAN_HOST='https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space';
const MAX_VIDEO=24*1024*1024, MAX_EVENT=256*1024;
const negative='blurry, deformed hands, distorted face, morphing identity, duplicate people, text, subtitles, watermark, logo, frozen frame';
const options=signal=>({credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal});
export function validateUploadPath(value){
 if(typeof value!=='string'||value.length>600||!/^\/tmp\/gradio\/[a-zA-Z0-9]{32,128}\/[A-Za-z0-9_.-]+$/.test(value)||value.includes('..'))throw Error('Unexpected provider upload path.');
 return value;
}
export function validateResult(value){
 if(typeof value!=='string'||value.length>1600)throw Error('Unexpected provider media link.');
 const u=new URL(value);
 if(u.origin!==WAN_HOST||u.username||u.password||u.search||u.hash||!/^\/gradio_api\/file=\/tmp\/gradio\/[A-Za-z0-9]{32,128}\/[A-Za-z0-9_.-]+\.mp4$/.test(u.pathname)||u.pathname.includes('..'))throw Error('Unexpected provider media link.');
 return u.href;
}
function checkedParams({prompt,duration,seed}){
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>1200)throw Error('Enter a prompt from 1 to 1200 characters.');
 if(!Number.isFinite(duration)||duration<.5||duration>5||Math.round(duration*2)!==duration*2)throw Error('Choose a duration from 0.5 to 5 seconds.');
 if(!Number.isInteger(seed)||seed<0||seed>2147483647)throw Error('Enter a valid seed.');
 return {prompt:prompt.trim(),duration,seed};
}
async function jsonResponse(r){
 if(!r.ok)throw Error('The free provider returned HTTP '+r.status+'. Try its own page later; no paid fallback was used.');
 const s=await r.text();if(s.length>MAX_EVENT)throw Error('Unexpected provider response size.');
 return JSON.parse(s);
}
async function eventResult(response){
 if(!response.ok||!response.body||!response.headers.get('content-type')?.includes('text/event-stream'))throw Error('The provider did not open a job stream.');
 const reader=response.body.getReader(),decoder=new TextDecoder();let pending='',bytes=0;
 try{while(true){
  const {done,value}=await reader.read();if(done)break;
  bytes+=value.byteLength;if(bytes>MAX_EVENT)throw Error('Provider event response exceeds limit.');
  pending=(pending+decoder.decode(value,{stream:true})).replace(/\r\n/g,'\n');
  let i;
  while((i=pending.indexOf('\n\n'))!==-1){
   const block=pending.slice(0,i).replace(/\r/g,'');pending=pending.slice(i+2);
   const event=block.split('\n').find(l=>l.startsWith('event:'))?.slice(6).trim();
   const payload=block.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trim()).join('\n');
   if(event==='error')throw Error('Free provider could not complete the shot (capacity, quota, or model error). No payment was attempted.');
   if(event==='complete'){const data=JSON.parse(payload);return validateResult(data?.[0]?.url);}
  }
 }}finally{await reader.cancel().catch(()=>{});}
 throw Error('The free provider closed the job without returning a clip.');
}
async function videoBlob(r){
 if(!r.ok||!r.body||!r.headers.get('content-type')?.toLowerCase().startsWith('video/mp4'))throw Error('Provider did not return an MP4.');
 const len=Number(r.headers.get('content-length')||0);if(len>MAX_VIDEO)throw Error('Clip exceeds the 24 MiB limit.');
 const rd=r.body.getReader();let total=0,chunks=[];
 try{for(;;){const {done,value}=await rd.read();if(done)break;total+=value.byteLength;if(total>MAX_VIDEO)throw Error('Clip exceeds the 24 MiB limit.');chunks.push(value);}}finally{await rd.cancel().catch(()=>{});}
 const blob=new Blob(chunks,{type:'video/mp4'});const sig=new Uint8Array(await blob.slice(4,8).arrayBuffer());if(sig.length!==4||String.fromCharCode(...sig)!=='ftyp')throw Error('Provider output is not a recognized MP4.');
 return blob;
}
export async function generateWanDemo({file,prompt,duration,seed,consent,signal,progress=()=>{}},fetcher=fetch){
 if(consent!==true)throw Error('Confirm the external public Space upload first.');
 if(!(file instanceof Blob)||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size<1||file.size>8*1024*1024)throw Error('Choose a PNG, JPEG, or WebP up to 8 MiB.');
 const p=checkedParams({prompt,duration,seed});
 const form=new FormData();const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[file.type];form.append('files',file,'reference.'+ext);
 progress('Uploading the confirmed reference image to the public Space…');
 const uploaded=await jsonResponse(await fetcher(WAN_HOST+'/gradio_api/upload',{...options(signal),method:'POST',body:form}));
 const path=validateUploadPath(uploaded?.[0]);
 const data=[{path,orig_name:'reference.'+ext,meta:{_type:'gradio.FileData'}},p.prompt,6,negative,p.duration,1,1,p.seed,false];
 progress('Submitting one free generation request…');
 const queued=await jsonResponse(await fetcher(WAN_HOST+'/gradio_api/call/generate_video',{...options(signal),method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data})}));
 if(!/^[a-f0-9]{32}$/.test(queued?.event_id||''))throw Error('Provider did not return a valid job identifier.');
 progress('Waiting on the shared free GPU; this may take a few minutes…');
 const result=await eventResult(await fetcher(WAN_HOST+'/gradio_api/call/generate_video/'+queued.event_id,options(signal)));
 progress('Downloading and checking the returned MP4…');
 return videoBlob(await fetcher(result,options(signal)));
}
