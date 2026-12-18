import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_INDEX_PATHS = new Set([
  "/",
  "/licensing",
  "/studio-licensing",
  "/guild",
  "/lil-lit",
  "/lil-lit-family.html",
  "/rights",
  "/invest",
  "/partners",
  "/press",
  "/founder",
  "/images/press/joey-sosa-joeygotmelit-founder-lit-gnosis-official-portrait.jpg",
  "/images/press/joey-sosa-joeygotmelit-author-entrepreneur-white-suit.jpg",
  "/images/press/joey-sosa-joeygotmelit-lityfied-studio-black-suit.jpg",
  "/images/press/joey-sosa-lit-gnosis-books-author-joeygotmelit.jpg",
  "/wholesale",
  "/academy",
  "/events",
  "/community",
  "/universe/studio.html",
  "/universe/tv.html",
  "/commercial-studio.html",
  "/universe/arcade.html",
  "/universe/continuum.html",
  "/universe.html",
  "/franchise-encyclopedia",
  "/franchise-encyclopedia/architect.html",
  "/franchise-encyclopedia/vespera.html",
  "/franchise-encyclopedia/vespera-and-the-seventh-window.html",
  "/franchise-encyclopedia/cipher-9.html",
  "/franchise-encyclopedia/midas-zero.html",
  "/franchise-encyclopedia/mirror-phantom.html",
  "/franchise-encyclopedia/energy-leech.html",
  "/franchise-encyclopedia/scarcity-warden.html",
  "/es/continuum",
  "/pt/continuum",
  "/hi/continuum",
  "/ja/continuum",
  "/fr/continuum",
  "/universe/atlas.html",
  "/universe/archetype-wars.html",
  "/universe/lantern-signal-es.html",
  "/universe/lantern-signal-pt-br.html",
  "/universe/who-taught-you-what-counts-as-normal.html",
]);

function publicIndexRequest(request: NextRequest) {
  // Next may represent the internal request URL with a local hostname. Use the received Host, not a forwarded host.
  return (request.method === "GET" || request.method === "HEAD") &&
    request.headers.get("host")?.toLowerCase() === "lityfied.com" &&
    request.nextUrl.search === "" &&
    PUBLIC_INDEX_PATHS.has(request.nextUrl.pathname);
}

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
  const resourcesAllowed = path === "/api/intentional-resources" && (
    request.method === "GET" ||
    (request.method === "POST" && request.headers.get("host")?.toLowerCase() === "lityfied.com" &&
     process.env.ENABLE_LITYFIED_RESOURCE_SIGNUP === "true")
  );
  // Dedicated handlers all enforce sandbox host and disabled-by-default flags.
  const sandboxApi = new Set([
    "/api/sandbox/passport-auth", "/api/sandbox/passport",
    "/api/sandbox/checkout", "/api/sandbox/stripe-webhook",
  ]);
  const sandboxAllowed = sandboxApi.has(path) && (request.method === "GET" || request.method === "POST");
  const studioPortalAllowed = path === "/api/studio-licensing" && (
    request.method === "GET" ||
    (request.method === "POST" && request.headers.get("host")?.toLowerCase() === "lityfied.com" &&
     process.env.ENABLE_LITYFIED_STUDIO_PORTAL === "true" &&
     process.env.ENABLE_LITYFIED_INQUIRIES === "true")
  );
  if (intakeAllowed || resourcesAllowed || sandboxAllowed || studioPortalAllowed) {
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
  if (!publicIndexRequest(request)) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}
export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico).*)" };
