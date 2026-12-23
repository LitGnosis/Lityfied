import { NextResponse } from 'next/server';
export const dynamic='force-dynamic';
// Retired by owner. No provider credentials or network requests are used.
const retired=()=>NextResponse.json({ok:false,error:'This service is retired. Use the local film planner.'},{status:410,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});
export const GET=retired;
export const POST=retired;
