import { readFile } from "node:fs/promises";
import path from "node:path";
import { renderLocalizedHome, isAdultHomeLocale } from "@/lib/localized-home";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isAdultHomeLocale(locale)) return new Response(null, { status: 404, headers: { "X-Robots-Tag": "noindex, nofollow" } });
  const html = await readFile(path.join(process.cwd(), "public", "index.html"), "utf8");
  return new Response(renderLocalizedHome(html, locale), { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Language": locale === "pt" ? "pt-BR" : locale,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; media-src 'self' blob: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
  } });
}
