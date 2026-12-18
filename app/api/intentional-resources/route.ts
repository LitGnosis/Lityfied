import {neon} from '@neondatabase/serverless';
import {handleSignup, result, VERSION} from './policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function config() {
  const url = process.env.LITYFIED_RESOURCE_DATABASE_URL;
  // Review builds stay off. Only the existing first-party origin may accept opt-ins.
  if (process.env.ENABLE_LITYFIED_RESOURCE_SIGNUP !== 'true' || !url) return null;
  return {url, origin: 'https://lityfied.com'};
}

export function GET() {
  return Response.json({enabled: Boolean(config()), version: VERSION}, {headers: {'Cache-Control': 'no-store'}});
}

export async function POST(req: Request) {
  const settings = config();
  if (!settings) return result(503, 'signup_unavailable');
  return handleSignup(req, settings.origin, async (email, version) => {
    const sql = neon(settings.url);
    const rows = await sql`SELECT lityfied_resources.record_signup(${email}, ${version}) AS receipt`;
    const receipt: unknown = rows[0]?.receipt;
    if (receipt === 'received' || receipt === 'duplicate' || receipt === 'full') return receipt;
    throw new Error('Invalid signup receipt');
  });
}
