import { NextResponse } from 'next/server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const api='https://lityfied-growth-live-api-5697.onrender.com';
async function read(path:string){
  try{const r=await fetch(api+path,{cache:'no-store',signal:AbortSignal.timeout(4500),redirect:'error'});
    if(!r.ok)return null;return await r.json();
  }catch{return null;}
}
export async function GET(){
  const [ready,unified,firefly,clip]=await Promise.all([read('/readyz'),read('/v1/unified/config'),read('/v1/firefly/config'),read('/v1/clip/availability')]);
  return NextResponse.json({backendReady:ready?.status==='ready',aiEnabled:unified?.enabled===true,fireflyEnabled:firefly?.enabled===true,loginEnabled:clip?.login_open===true,videoEnabled:unified?.video_enabled===true,membershipOpen:unified?.membership_open===true},{headers:{'Cache-Control':'no-store'}});
}
