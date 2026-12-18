// Never infer identity from browser data or fall back to production secrets.
const liveHosts = ["lityfied.com", "litgnosis.com", "lityfied-web-render.onrender.com"];
function parseUrl(value: string) { try { return new URL(value); } catch { return null; } }
const live = (hostname: string) => liveHosts.some(h => hostname === h || hostname.endsWith("." + h));
function configuredOrigin() {
  if (process.env.LITYFIED_SANDBOX_ENABLED !== "true") return null;
  const raw = process.env.LITYFIED_SANDBOX_ORIGIN ?? "";
  const url = parseUrl(raw);
  if (!url || raw !== url.origin || live(url.hostname)) return null;
  if (url.protocol === "https:" && !url.port && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(url.hostname)) return url.origin;
  if (process.env.NODE_ENV !== "production" && url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1")) return url.origin;
  return null;
}
function allowedRequestHost(req: Request) {
  const origin = configuredOrigin();
  const url = parseUrl(req.url);
  if (!origin || !url || url.origin !== origin || live(url.hostname)) return null;
  const host = req.headers.get("host");
  if (host !== null && host.toLowerCase() !== url.host) return null;
  return origin;
}
export function passportSandboxOrigin(req: Request): string | null {
  const origin = allowedRequestHost(req);
  const supplied = req.headers.get("origin");
  if (!origin || (supplied !== null && supplied !== origin)) return null;
  if (req.method !== "GET" && req.method !== "HEAD" && supplied !== origin) return null;
  return origin;
}
/** Only for Stripe webhook ingress; the caller must verify the raw-body Stripe signature. */
export function passportSandboxWebhookHost(req: Request): string | null {
  if (req.method !== "POST" || req.headers.has("origin")) return null;
  return allowedRequestHost(req);
}
export function passportSandboxSupabaseConfig(): { url: string; anonKey: string } | null {
  if (!configuredOrigin()) return null;
  const raw = process.env.LITYFIED_SANDBOX_SUPABASE_URL ?? "";
  const url = parseUrl(raw);
  const anonKey = process.env.LITYFIED_SANDBOX_SUPABASE_ANON_KEY ?? "";
  if (!url || raw !== url.origin || url.protocol !== "https:" || url.port ||
      !/^[a-z0-9]{8,40}\.supabase\.co$/.test(url.hostname)) return null;
  if (/^sb_publishable_[A-Za-z0-9_-]{16,300}$/.test(anonKey)) return { url: url.origin, anonKey };
  const jwt = anonKey.match(/^[A-Za-z0-9_-]{10,512}\.([A-Za-z0-9_-]{10,1500})\.[A-Za-z0-9_-]{10,512}$/);
  if (!jwt) return null;
  // Inspect the credential class only; the Supabase endpoint authenticates it.
  try {
    const info = JSON.parse(Buffer.from(jwt[1], "base64url").toString("utf8"));
    return info.role === "anon" && info.ref === url.hostname.split(".")[0] ? { url: url.origin, anonKey } : null;
  } catch { return null; }
}
export function passportSandboxDatabaseUrl(): string | null {
  if (!configuredOrigin()) return null;
  const raw = process.env.LITYFIED_SANDBOX_DATABASE_URL ?? "";
  const url = parseUrl(raw);
  if (!url || url.protocol !== "postgresql:" || url.pathname !== "/lityfied_sandbox" ||
      !/^[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) || !url.username || !url.password ||
      url.hash || (url.port && url.port !== "5432")) return null;
  const params = url.searchParams;
  if (![...params.keys()].every(k => k === "sslmode" || k === "channel_binding") ||
      params.getAll("sslmode").length !== 1 || !["require","verify-full"].includes(params.get("sslmode") ?? "") ||
      params.getAll("channel_binding").length > 1 ||
      (params.has("channel_binding") && params.get("channel_binding") !== "require")) return null;
  return raw;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type SandboxIdentity =
  | { kind: "verified"; identity: { id: string } }
  | { kind: "disabled" | "unauthorized" | "unavailable" };

export async function resolvePassportSandboxIdentity(req: Request): Promise<SandboxIdentity> {
  if (!passportSandboxOrigin(req)) return { kind: "disabled" };
  const config = passportSandboxSupabaseConfig();
  if (!config) return { kind: "unavailable" };
  const auth = req.headers.get("authorization") ?? "";
  if (auth.length > 7000 || !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)) return { kind: "unauthorized" };
  try {
    const response = await fetch(config.url + "/auth/v1/user", {
      headers: { authorization: auth, apikey: config.anonKey, accept: "application/json" },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4500),
    });
    if (response.status === 401 || response.status === 403) return { kind: "unauthorized" };
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return { kind: "unavailable" };
    const user = await response.json();
    if (!user || typeof user.id !== "string" || !UUID.test(user.id) ||
        user.role !== "authenticated" || user.is_anonymous === true) return { kind: "unauthorized" };
    return { kind: "verified", identity: { id: user.id.toLowerCase() } };
  } catch { return { kind: "unavailable" }; }
}
export async function passportSandboxIdentity(req: Request): Promise<{ id: string } | null> {
  const result = await resolvePassportSandboxIdentity(req);
  return result.kind === "verified" ? result.identity : null;
}
export const VISITS = ["pillar-0","pillar-1","pillar-2","pillar-3","pillar-4","pillar-5","pillar-6","feature-0","feature-2","feature-3","feature-4","feature-5"] as const;
export const UNLOCKS = ["first-awakening-v1","illusion-breaker","sovereign-protector"] as const;
type Progress = { visits: string[]; unlocks: string[]; xp: number };
function validList(input: unknown, allowed: readonly string[]): string[] | null {
  if (!Array.isArray(input) || input.length > allowed.length ||
      !input.every(x => typeof x === "string" && allowed.includes(x))) return null;
  return [...new Set(input as string[])].sort();
}
export function passportSandboxImport(input: unknown): Omit<Progress, "xp"> | null {
  if (typeof input !== "object" || !input || Array.isArray(input)) return null;
  const record = input as Record<string, unknown>;
  if (Object.keys(record).length !== 2 || !Object.hasOwn(record, "visits") || !Object.hasOwn(record, "unlocks")) return null;
  const visits = validList(record.visits, VISITS);
  const unlocks = validList(record.unlocks, UNLOCKS);
  return visits && unlocks ? { visits, unlocks } : null;
}
export function passportSandboxProgress(row: { visits?: unknown; unlocks?: unknown }): Progress {
  const visits = validList(row.visits, VISITS) ?? [];
  const unlocks = validList(row.unlocks, UNLOCKS) ?? [];
  return { visits, unlocks, xp: 20 * visits.length };
}
