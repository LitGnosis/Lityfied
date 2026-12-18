import { neon } from "@neondatabase/serverless";
import {
  passportSandboxDatabaseUrl, passportSandboxImport, passportSandboxProgress,
  resolvePassportSandboxIdentity,
} from "../../../../lib/passport-sandbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow",
      "x-content-type-options": "nosniff", vary: "Authorization, Origin" },
  });
}

async function authenticated(req: Request) {
  const result = await resolvePassportSandboxIdentity(req);
  if (result.kind === "disabled") return respond({ error: "Not found" }, 404);
  if (result.kind === "unauthorized") return respond({ error: "Sign in required" }, 401);
  if (result.kind !== "verified") return respond({ error: "Sandbox unavailable" }, 503);
  const url = passportSandboxDatabaseUrl();
  if (!url) return respond({ error: "Sandbox unavailable" }, 503);
  return { id: result.identity.id, sql: neon(url) };
}

type Sandbox = Exclude<Awaited<ReturnType<typeof authenticated>>, Response>;
async function read({ id, sql }: Sandbox) {
  const [row] = await sql`
    SELECT COALESCE((SELECT visits FROM lityfied_sandbox.passport_progress
                      WHERE account_id = ${id}::uuid), '{}'::text[]) AS visits,
           COALESCE((SELECT unlocks FROM lityfied_sandbox.passport_progress
                      WHERE account_id = ${id}::uuid), '{}'::text[]) AS unlocks,
           COALESCE((SELECT tier FROM lityfied_sandbox.subscriptions
                      WHERE account_id = ${id}::uuid AND status IN ('active', 'trialing')
                      ORDER BY CASE tier WHEN 'sovereign-annual' THEN 0 ELSE 1 END,
                               observed_at DESC, subscription_id ASC LIMIT 1), 'free') AS tier
  `;
  const tier = row?.tier === "sovereign-monthly" || row?.tier === "sovereign-annual" ? row.tier : "free";
  return respond({ progress: passportSandboxProgress(row ?? {}), tier });
}

export async function GET(req: Request) {
  try {
    const account = await authenticated(req);
    if (account instanceof Response) return account;
    return await read(account);
  } catch { return respond({ error: "Sandbox unavailable" }, 503); }
}

const MAX_IMPORT = 2048;
async function readImport(req: Request): Promise<unknown> {
  if (!req.body || !/^application\/json(?:\s*;|\s*$)/i.test(req.headers.get("content-type") ?? "")) return null;
  const length = req.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_IMPORT)) return null;
  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let content = "";
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_IMPORT) {
        void reader.cancel().catch(() => {});
        return null;
      }
      content += decoder.decode(value, { stream: true });
    }
    return JSON.parse(content + decoder.decode());
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export async function POST(req: Request) {
  try {
    const account = await authenticated(req);
    if (account instanceof Response) return account;
    const body = passportSandboxImport(await readImport(req));
    if (!body) return respond({ error: "Expected allowlisted visits and unlocks" }, 400);
    const { id, sql } = account;
    if (!body.visits.length && !body.unlocks.length) return await read(account);
    // Conflict updates serialize writes for the same account. Older device copies never
    // revoke progress and browser claims never write subscription tables or raw XP.
    await sql.transaction([
      sql`INSERT INTO lityfied_sandbox.passport_accounts (account_id)
          VALUES (${id}::uuid) ON CONFLICT (account_id) DO NOTHING`,
      sql`INSERT INTO lityfied_sandbox.passport_progress AS saved (account_id, visits, unlocks)
          VALUES (${id}::uuid,
                  ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(body.visits)}::jsonb)),
                  ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(body.unlocks)}::jsonb)))
          ON CONFLICT (account_id) DO UPDATE SET
            visits = ARRAY(SELECT DISTINCT value FROM unnest(saved.visits || EXCLUDED.visits) AS item(value) ORDER BY value),
            unlocks = ARRAY(SELECT DISTINCT value FROM unnest(saved.unlocks || EXCLUDED.unlocks) AS item(value) ORDER BY value)
      `,
    ]);
    return await read(account);
  } catch { return respond({ error: "Sandbox unavailable" }, 503); }
}
