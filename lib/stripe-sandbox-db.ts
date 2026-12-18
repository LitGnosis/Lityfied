import { Pool } from "@neondatabase/serverless";

let pool: Pool | null = null;
let previousUrl: string | null = null;

export function stripeSandboxPool(dedicatedUrl: string) {
  if (pool && previousUrl === dedicatedUrl) return pool;
  if (pool) void pool.end().catch(() => {});
  pool = new Pool({
    connectionString: dedicatedUrl,
    max: 3,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 3000,
    allowExitOnIdle: true,
  });
  previousUrl = dedicatedUrl;
  pool.on("error", () => {}); // Idle sockets can close independently; never surface connection details.
  return pool;
}
