import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
export async function POST() {
  return NextResponse.json({ok:false,error:'Cloud saving and AI generation are not connected yet. Local project editing remains available.'},{status:503,headers:{'Cache-Control':'no-store'}});
}
export async function GET() {
  return NextResponse.json({ok:false,service:'creator-lab',cloud:false,ai:false,serverRendering:false},{status:503,headers:{'Cache-Control':'no-store'}});
}
