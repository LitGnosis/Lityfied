import {singletonWatchPartyHandler} from '../../../lib/watch-party-http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const handler=singletonWatchPartyHandler({enabled:()=>process.env.LITYFIED_WATCH_PARTY==='enabled'});
export async function POST(request:Request){return handler(request)}
