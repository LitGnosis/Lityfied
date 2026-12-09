import {NextResponse} from 'next/server';
// Legacy retail orders still reconcile through the original signed webhook.
// Never create a new payment from the archived, static product catalog.
export async function POST(){
 return NextResponse.json({error:'Legacy retail checkout is closed',studio:'https://lityfied.com/unified'},{status:410,headers:{'Cache-Control':'no-store'}});
}
