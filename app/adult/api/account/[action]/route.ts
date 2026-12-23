import { adultAccountRoute } from '../../../../../lib/lityfied-adult-auth';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req:Request,{params}:{params:Promise<{action:string}>}){return adultAccountRoute(req,(await params).action);}
export async function POST(req:Request,{params}:{params:Promise<{action:string}>}){return adultAccountRoute(req,(await params).action);}
