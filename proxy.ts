import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_INDEX_PATHS = new Set([
  "/policies",
  "/facilitators",
  "/global",
  "/links",
  "/joey-sosa",
  "/es/joey-sosa",
  "/pt/joey-sosa",
  "/fr/joey-sosa",
  "/hi/joey-sosa",
  "/ja/joey-sosa",
  "/deals",
  "/sponsors",
  "/es/global",
  "/pt/global",
  "/fr/global",
  "/hi/global",
  "/ja/global",
  "/ar/global",
  "/de/global",
  "/ko/global",
  "/id/global",
  "/clippers",
  "/creator-services",
  "/",
  "/studio-home",
  "/es",
  "/pt",
  "/fr",
  "/hi",
  "/ja",
  "/ar",
  "/ar/continuum",
  "/de",
  "/de/continuum",
  "/ko",
  "/ko/continuum",
  "/id",
  "/id/continuum",

  "/books",
  "/illumination/index.html",
  "/embed/ritual",
  "/licensing",
  "/studio-licensing",
  "/guild",
  "/channel-matrix.html",
  "/lil-lit",
  "/rights",
  "/search",
  "/divisions",
  "/agencies",
  "/trust",
  "/gaming",
  "/developers",
  "/distribution",
  "/acquisitions",
  "/co-production",
  "/newsroom",
  "/invest",
  "/partners",
  "/es/partners",
  "/pt/partners",
  "/fr/partners",
  "/hi/partners",
  "/ja/partners",
  "/press",
  "/founder",
  "/images/press/joey-sosa-joeygotmelit-founder-lit-gnosis-official-portrait.jpg",
  "/images/press/joey-sosa-joeygotmelit-author-entrepreneur-white-suit.jpg",
  "/images/press/joey-sosa-joeygotmelit-lityfied-studio-black-suit.jpg",
  "/images/press/joey-sosa-lit-gnosis-books-author-joeygotmelit.jpg",
  "/wholesale",
  "/shop",
  "/academy",
  "/events",
  "/community",
  "/universe/studio.html",
  "/universe/tv.html",
  "/watch/live",
  "/watch/tv",
  "/watch/open-catalog",
  "/watch/mindset",
  "/watch/advertise",
  "/watch/independent",
  "/watch/originals",
  "/universe/listen.html",
  "/universe/screening-slate.html",
  "/universe/screening-technical.html",
  "/universe/watch-studio-ident.html",
  "/commercial-studio.html",
  "/universe/branded-worlds/index.html",
  "/universe/arcade.html",
  "/universe/arcade-partners.html",
  "/universe/signal-runner.html",
  "/universe/illumination-core.html",
  "/universe/programming-theater/index.html",
  "/vault-creators.html",
  "/universe/continuum.html",
  "/universe/continuum-quick-reference.html",
  "/universe/world-exchange.html",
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
  "/universe/passport.html",
  "/universe/lantern-signal.html",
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
  const localPath = request.nextUrl.pathname;
  if (localPath === "/universe/watch-programming-episode-one.html" || localPath === "/universe/programming-episode-one" || localPath.startsWith("/universe/programming-episode-one/")) {
    return new NextResponse(request.method === "HEAD" ? null : "This viewing edition has been withdrawn. Browse current screenings at /watch.", { status: 410, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Content-Type": "text/plain; charset=utf-8", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'", "Referrer-Policy": "no-referrer" } });
  }
  // Owner's full-length HD release policy: retain original bytes in the
  // private repository but deny public short screening media and old HLS.
  const withdrawnWatch = new Set([
    "/universe/watch-borrowed-door.html", "/universe/watch-vespera-seventh-window.html",
    "/universe/watch-programming-teaser.html", "/universe/the-borrowed-door.mp4",
    "/universe/friday-lore/vespera-and-the-seventh-window/short.mp4",
    "/universe/studio-front/programming-teaser-inline.mp4"
  ]);
  if (withdrawnWatch.has(localPath) || localPath.startsWith("/universe/hls/borrowed-door/")) {
    return new NextResponse(request.method === "HEAD" ? null : "This short viewing edition is withheld under the full-length HD streaming policy. Browse current screenings at /watch.", { status: 410, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Content-Type": "text/plain; charset=utf-8", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'", "Referrer-Policy": "no-referrer" } });
  }
  // Unreleased account and global-ranking pages are not customer-facing until
  // the existing verified production flags are explicitly enabled. The API
  // handlers remain separately fail-closed.
  const accountPage = /^\/adult\/account(?:\/.*)?$/.test(localPath);
  const leaderboardPage = /^\/adult\/leaderboard(?:\/.*)?$/.test(localPath);
  if ((accountPage && process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS !== "true") ||
      (leaderboardPage && (process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS !== "true" || process.env.ENABLE_LITYFIED_LEADERBOARDS !== "true"))) {
    return NextResponse.json({error:"Not found"},{status:404,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
  }

  // Internal experimental provider bridge and source files are not customer-facing.
  // Deny direct URLs as well as removing discoverability; no credentials or public render proxy.
  if (/^\/creator-lab\/(?:wan-demo|motion-bridge)(?:[-./]|$)/i.test(localPath) ||
      /^\/creator-lab\/longform-tools(?:\/|$)/i.test(localPath)) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'", "Referrer-Policy": "no-referrer" } });
  }
  // Local workshop assets are off by default, even if this branch is deployed.
  if (localPath === "/studio-editor" || localPath === "/studio-editor.html" ||
      localPath === "/studio-editor/" || localPath.startsWith("/studio-editor/")) {
    const host = request.headers.get("host") ?? "";
    const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i.test(host);
    const readonly = request.method === "GET" || request.method === "HEAD";
    if (process.env.LITYFIED_LOCAL_SCENE_EDITOR !== "true" || !loopback || !readonly) {
      return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
    }
    const response = NextResponse.next();
    response.headers.set("X-Lityfied-Local-Editor", "true");
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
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
  // Exact route exceptions: all new handlers independently enforce feature flags,
  // strict same-origin methods, bounded validation, authentication where required.
  const optionalAdultAllowed = (
    path === "/api/aura-room" && request.method === "POST"
  ) || (
    path === "/api/watch-party" && request.method === "POST" && process.env.LITYFIED_WATCH_PARTY === "enabled"
  ) || (
    path === "/adult/api/leaderboard" && (request.method === "GET" || request.method === "POST")
  ) || (
    /^\/adult\/api\/account\/(?:status|me|deals|deal|clients)$/.test(path) && request.method === "GET"
  ) || (
    /^\/adult\/api\/account\/(?:activate|login|logout|open-deal|advance)$/.test(path) && request.method === "POST"
  ) || (
    /^\/adult\/api\/studio\/(?:status|drafts|templates|submissions)$/.test(path) && request.method === "GET"
  ) || (
    /^\/adult\/api\/studio\/(?:consent|save-draft|submit-review|moderate)$/.test(path) && request.method === "POST" &&
    process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS === "true" && process.env.ENABLE_LITYFIED_HOSTED_STUDIO === "true"
  ) || (
    /^\/adult\/api\/cloud-sync\/(?:status|state)$/.test(path) && request.method === "GET"
  ) || (
    /^\/adult\/api\/cloud-sync\/(?:consent|mutate)$/.test(path) && request.method === "POST" &&
    process.env.ENABLE_LITYFIED_ADULT_ACCOUNTS === "true" && process.env.ENABLE_LITYFIED_CLOUD_SYNC === "true"
  );
  // Public, deterministic schedule data never reads account state or mutates storage.
  const watchGuideAllowed = (path === "/api/watch/live/guide" || path === "/api/watch/tv-feed.json") &&
    (request.method === "GET" || request.method === "HEAD");
  if (intakeAllowed || optionalAdultAllowed || watchGuideAllowed) {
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
