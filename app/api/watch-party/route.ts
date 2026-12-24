import {singletonWatchPartyHandler} from '../../../lib/watch-party-http.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const handler=singletonWatchPartyHandler({enabled:()=>false /* No eligible first-party full-length HD title is approved. */});
export async function POST(request:Request){return handler(request)}
