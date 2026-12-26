import {createScopedPgQuery,sameDatabaseDistinctRoles} from '@/lib/lityfied-pg';
import {authorizeAdult} from '@/lib/lityfied-adult-auth';
import {createLeaderboardService} from '@/lib/lityfied-leaderboard-service.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
function cfg(){const url=process.env.LITYFIED_LEADERBOARD_DATABASE_URL;const adult=process.env.LITYFIED_ADULT_DATABASE_URL;return process.env.ENABLE_LITYFIED_LEADERBOARDS==='true'&&url&&adult&&sameDatabaseDistinctRoles(adult,url)?url:null;}
function service(){const url=cfg();return createLeaderboardService({configured:!!url,authorize:authorizeAdult,queryFactory:()=>{if(!url)throw Error('unconfigured leaderboard');return createScopedPgQuery(url);}});}
export async function GET(req:Request){return service().get(req);}
export async function POST(req:Request){return service().post(req);}
