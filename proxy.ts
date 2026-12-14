import { NextResponse, type NextRequest } from "next/server";

/**
 * Preview-only safety gate. No live customer purchase, webhook, lead capture
 * or cron may run on this Railway staging service before production signoff.
 * This file lives on a migration branch, not the live Vercel deployment.
 */
export function proxy(request: NextRequest) {
  if (process.env.RAILWAY_MIGRATION_READONLY !== "true") {
    return NextResponse.next();
  }
  const path = request.nextUrl.pathname;
  // The intake route enforces its own configuration, origin, validation and limits.
  // Preserve the existing read-only defaults for every other API and method.
  const intakeAllowed = path === "/api/inquiries" && (
    request.method === "GET" ||
    (request.method === "POST" && process.env.ENABLE_LITYFIED_INQUIRIES === "true")
  );
  if (intakeAllowed) {
    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  if (path === "/api" || path.startsWith("/api/") ||
      (request.method !== "GET" && request.method !== "HEAD")) {
    return NextResponse.json(
      { error: "Railway migration preview is read-only.", chargeAttempted: false },
      { status: 403, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } }
    );
  }
  const response = NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico).*)" };
