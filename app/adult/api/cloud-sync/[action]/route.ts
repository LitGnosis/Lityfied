import {cloudSyncRoute} from '../../../../../lib/lityfied-cloud-sync-auth';
export const dynamic='force-dynamic';export const runtime='nodejs';
export async function GET(req:Request,{params}:{params:Promise<{action:string}>}){return cloudSyncRoute(req,(await params).action);}
export async function POST(req:Request,{params}:{params:Promise<{action:string}>}){return cloudSyncRoute(req,(await params).action);}
