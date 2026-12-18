import assert from "node:assert/strict";
import { test } from "node:test";
import { GET, POST } from "../app/api/sandbox/passport/route";
import {
  passportSandboxDatabaseUrl, passportSandboxIdentity, passportSandboxOrigin,
  passportSandboxSupabaseConfig, passportSandboxWebhookHost,
} from "../lib/passport-sandbox";

const origin = "https://lityfied-preview.example";
const url = origin + "/api/sandbox/passport";
const idA = "a1000000-0000-4000-a000-000000000001";
const idB = "b1000000-0000-4000-b000-000000000002";
const env = {
  LITYFIED_SANDBOX_ENABLED: "true",
  LITYFIED_SANDBOX_ORIGIN: origin,
  LITYFIED_SANDBOX_SUPABASE_URL: "https://abcdefghijklmnop.supabase.co",
  LITYFIED_SANDBOX_SUPABASE_ANON_KEY: "sb_publishable_fixture-not-a-secret",
  LITYFIED_SANDBOX_DATABASE_URL: "postgresql://sandbox:fixture@ep-example.neon.tech/lityfied_sandbox?sslmode=require",
};
type Stored = { visits: string[]; unlocks: string[] };
const records = new Map<string, Stored>();
const tiers = new Map<string, string>();
const empty = { fields: [], rows: [] };
const fields = [{ name: "visits", dataTypeID: 1009 }, { name: "unlocks", dataTypeID: 1009 }, { name: "tier", dataTypeID: 25 }];
const authz = (u: string) => "Bearer fixture." + u + ".signature";
const req = (method = "GET", body?: string, auth = "alice", current = url, sentOrigin = origin) => {
  const headers = new Headers({ authorization: authz(auth) });
  if (method === "POST") {
    headers.set("origin", sentOrigin);
    headers.set("content-type", "application/json");
  }
  return new Request(current, { method, headers, body });
};
const emptyPayload = { visits: [], unlocks: [] };
const merged = (listA: string[] = [], listB: string[] = []) => [...new Set([...listA, ...listB])].sort();
const encodePG = (array: string[]) => "{" + array.join(",") + "}";
let providerCalls = 0;
let dbCalls = 0;
const restore = { ...process.env };
const savedFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const target = String(input);
  const headers = new Headers(init?.headers);
  if (target === env.LITYFIED_SANDBOX_SUPABASE_URL + "/auth/v1/user") {
    providerCalls++;
    assert.equal(headers.get("apikey"), env.LITYFIED_SANDBOX_SUPABASE_ANON_KEY);
    assert.equal(init?.redirect, "error");
    const auth = headers.get("authorization");
    if (auth === authz("provider-error")) return new Response("unavailable", { status: 503 });
    if (auth === authz("rejected")) return new Response("rejected", { status: 401 });
    if (auth === authz("anonymous")) return Response.json({ id: idA, role: "authenticated", is_anonymous: true });
    return Response.json({ id: auth === authz("alice") ? idA : idB, role: "authenticated",
      email: "not-persisted@example.test" });
  }
  if (!/^https:\/\/api\.neon\.tech\/sql$/.test(target)) throw new Error("Unexpected fake dependency");
  dbCalls++;
  const request = JSON.parse(String(init?.body));
  if (request.queries) {
    assert.match(request.queries[0].query,/INSERT INTO lityfied_sandbox\.passport_accounts/);
    const update = request.queries[1];
    assert.match(update.query,/ON CONFLICT \(account_id\) DO UPDATE/);
    assert.match(update.query,/DISTINCT/);
    assert.doesNotMatch(update.query,/subscriptions/);
    const [id, visits, unlocks] = update.params;
    assert.equal(request.queries[0].params[0], id);
    const existing = records.get(id) ?? { visits: [], unlocks: [] };
    records.set(id, { visits: merged(existing.visits, JSON.parse(visits)), unlocks: merged(existing.unlocks, JSON.parse(unlocks)) });
    return Response.json({ results: [empty, empty] });
  }
  const [id] = request.params;
  assert.ok(request.params.every((param: string) => param === id));
  assert.match(request.query, /status IN \('active', 'trialing'\)/);
  const row = records.get(id) ?? { visits: [], unlocks: [] };
  return Response.json({ fields, rows: [[encodePG(row.visits), encodePG(row.unlocks), tiers.get(id) ?? "free"]] });
};

test("Passport sandbox: guarded identity, strict imports, distinct accounts, and read-only paid tiers", async () => {
  try {
    Object.assign(process.env, env);
    delete process.env.LITYFIED_SANDBOX_ENABLED;
    assert.equal((await GET(req())).status, 404);
    assert.equal(providerCalls, 0);
    Object.assign(process.env, env);

    for (const host of ["lityfied.com","www.lityfied.com","lityfied-web-render.onrender.com","litgnosis.com"]) {
      process.env.LITYFIED_SANDBOX_ORIGIN = "https://" + host;
      const wrong = new Request("https://" + host + "/api/sandbox/passport");
      assert.equal(passportSandboxOrigin(wrong), null);
      assert.equal((await GET(wrong)).status, 404);
    }
    Object.assign(process.env, env);
    assert.equal(passportSandboxOrigin(new Request(url, { headers: { host: "lityfied.com" } })), null);
    assert.equal(passportSandboxOrigin(new Request("https://other.example/abc", { headers: { "x-forwarded-host": "lityfied-preview.example" } })), null);
    assert.equal(passportSandboxOrigin(new Request(url, { method: "POST" })), null);
    assert.equal(passportSandboxWebhookHost(new Request(url, { method: "POST" })), origin);
    assert.equal(passportSandboxWebhookHost(req("POST", "{}")), null);
    assert.equal((await POST(req("POST", "{}", "alice", url, "https://other.example"))).status, 404);
    assert.equal(providerCalls, 0);

    process.env.LITYFIED_SANDBOX_SUPABASE_ANON_KEY = "sb_secret_fixture-not-a-secret";
    assert.equal(passportSandboxSupabaseConfig(), null);
    assert.equal((await GET(req())).status, 503);
    Object.assign(process.env, env);
    assert.equal((await GET(new Request(url))).status, 401);
    assert.equal((await GET(req("GET", undefined, "rejected"))).status, 401);
    assert.equal((await GET(req("GET", undefined, "provider-error"))).status, 503);
    assert.equal(await passportSandboxIdentity(req("GET", undefined, "anonymous")), null);
    assert.deepEqual(await passportSandboxIdentity(req()), { id: idA });
    assert.equal(dbCalls, 0);

    process.env.LITYFIED_SANDBOX_DATABASE_URL = env.LITYFIED_SANDBOX_DATABASE_URL.replace("/lityfied_sandbox", "/production");
    assert.equal(passportSandboxDatabaseUrl(), null);
    assert.equal((await GET(req())).status, 503);
    process.env.LITYFIED_SANDBOX_DATABASE_URL = env.LITYFIED_SANDBOX_DATABASE_URL + "&sslmode=disable";
    assert.equal(passportSandboxDatabaseUrl(), null);
    assert.equal(dbCalls, 0);
    Object.assign(process.env, env);

    for (const p of [{ ...emptyPayload, account_id: idB }, { ...emptyPayload, tier: "sovereign-annual" },
      { ...emptyPayload, xp: 10000 }, { ...emptyPayload, visits: ["feature-1"] },
      { ...emptyPayload, unlocks: ["family-badge"] }, { ...emptyPayload, visits: ["a".repeat(3000)] }, { visits: null }]) {
      assert.equal((await POST(req("POST", JSON.stringify(p)))).status, 400);
    }
    assert.equal(dbCalls, 0);
    const first = req("POST", JSON.stringify({ visits: ["pillar-0","pillar-0"], unlocks: ["first-awakening-v1"] }));
    const r = await POST(first);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await r.json(), { progress: { visits: ["pillar-0"], unlocks: ["first-awakening-v1"], xp: 20 }, tier: "free" });

    const copy = { visits: ["pillar-0","feature-3"], unlocks: ["illusion-breaker"] };
    const done = (await Promise.all([copy, copy].map(body => POST(req("POST", JSON.stringify(body))))));
    assert.ok(done.every(response => response.status === 200));
    tiers.set(idA, "sovereign-monthly");
    assert.deepEqual(await (await GET(req())).json(), { progress: { visits: ["feature-3","pillar-0"],
      unlocks: ["first-awakening-v1","illusion-breaker"], xp: 40 }, tier: "sovereign-monthly" });
    assert.deepEqual(await (await GET(req("GET", undefined, "bob"))).json(), {
      progress: { visits: [], unlocks: [], xp: 0 }, tier: "free",
    });
  } finally {
    for (const k of Object.keys(env)) {
      if (restore[k] === undefined) delete process.env[k];
      else process.env[k] = restore[k];
    }
    globalThis.fetch = savedFetch;
  }
});
