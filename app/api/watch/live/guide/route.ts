import { buildGuide, PUBLIC_WATCH_HEADERS } from '../../../../../lib/lityfied-watch-guide.mjs';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export function GET() {
  return Response.json(buildGuide(), { headers: PUBLIC_WATCH_HEADERS });
}
