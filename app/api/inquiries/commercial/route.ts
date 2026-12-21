import { neon } from '@neondatabase/serverless';
import { ORIGIN, MAX_BYTES, normalize, fingerprint, readLimited } from '../policy';

export const runtime = 'nodejs';

function config() {
  const url = process.env.LITYFIED_INQUIRY_DATABASE_URL;
  const key = process.env.LITYFIED_INQUIRY_DEDUP_SECRET;
  if (process.env.ENABLE_LITYFIED_COMMERCIAL_INTAKE !== 'true' || !url || !key || key.length < 32) return null;
  return { url, key };
}

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}
function result(status: number, code: string) { return json({ status: code }, status); }

export function GET() { return json({ enabled: !!config() }); }

export async function POST(req: Request) {
  const cfg = config();
  if (!cfg) return result(503, 'inquiry_unavailable');
  if (req.headers.get('origin') !== ORIGIN || req.headers.get('sec-fetch-site') !== 'same-origin') return result(403, 'origin_not_allowed');
  if (req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return result(415, 'json_required');
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES) return result(413, 'request_too_large');
  const raw = await readLimited(req);
  const item = normalize(raw);
  if (!item || item.kind !== 'licensing' || !item.details.startsWith('[Commercial Studio] ')) return result(400, 'invalid_inquiry');
  try {
    const sql = neon(cfg.url);
    const digest = fingerprint(cfg.key, item);
    const rows = await sql`SELECT lityfied_intake.submit(${digest},${item.kind},${item.email},${item.organization},${item.country},${item.details}) AS acceptance`;
    if (rows[0]?.acceptance === 'full') return result(429, 'try_later');
    if (rows[0]?.acceptance !== 'received' && rows[0]?.acceptance !== 'duplicate') return result(503, 'inquiry_unavailable');
    return result(202, 'received_for_review');
  } catch { return result(503, 'inquiry_unavailable'); }
}
