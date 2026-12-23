import {singletonAuraHandler} from "../../../lib/aura-room-http.mjs";
export const runtime="nodejs";
export const dynamic="force-dynamic";
// Single process only. Gate remains off until operator verifies hosting topology and live test.
const roomHandler=singletonAuraHandler({enabled:()=>process.env.LITYFIED_AURA_ONLINE==="enabled"});
export async function POST(req:Request){return roomHandler(req);}
