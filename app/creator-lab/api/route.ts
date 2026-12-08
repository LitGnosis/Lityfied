import { NextResponse } from 'next/server';
export const dynamic='force-dynamic';
const studio='https://lityfied-growth-live-api-5697.onrender.com/unified';
export async function GET(){
 try{const r=await fetch('https://lityfied-growth-live-api-5697.onrender.com/v1/unified/config',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('Studio unavailable');return NextResponse.json({ok:true,service:'creator-lab',legacyCloudSync:false,studio,config:await r.json()},{headers:{'Cache-Control':'no-store'}})}
 catch{return NextResponse.json({ok:false,service:'creator-lab',studio,error:'Studio status unavailable'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
export async function POST(){return NextResponse.json({ok:false,studio,error:'Legacy recovery-key sync is unsupported. Export your local project and use the authenticated studio. Your local project is unchanged.'},{status:410,headers:{'Cache-Control':'no-store'}})}
