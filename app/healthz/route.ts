export const dynamic = "force-dynamic";

// Process liveness only. No database, queue, payment or provider checks.
export function GET() {
  return Response.json(
    { status: "ok" },
    { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } },
  );
}
