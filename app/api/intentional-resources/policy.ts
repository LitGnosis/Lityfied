export const VERSION = 'intentional-kit-en-v1';
const MAX_BYTES = 1024;

export const result = (code: number, status: string) =>
  Response.json({status}, {status: code, headers: {'Cache-Control': 'no-store'}});

async function body(req: Request): Promise<unknown> {
  if (!req.body || Number(req.headers.get('content-length') ?? 0) > MAX_BYTES) return null;
  const reader = req.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal: true});
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, {stream: true});
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function normalize(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 3 || input.version !== VERSION ||
      input.consent !== true || typeof input.email !== 'string') return null;
  const email = input.email.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email)) return null;
  const [local, domain] = email.split('@');
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
      domain.split('.').some(part => part.length > 63)) return null;
  return email;
}

export async function handleSignup(
  req: Request, origin: string,
  save: (email: string, version: string) => Promise<'received' | 'duplicate' | 'full'>
) {
  const fetchSite = req.headers.get('sec-fetch-site');
  if (req.headers.get('origin') !== origin || (fetchSite && fetchSite !== 'same-origin')) {
    return result(403, 'origin_not_allowed');
  }
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return result(415, 'json_required');
  }
  const email = normalize(await body(req));
  if (!email) return result(400, 'invalid_signup');
  try {
    const receipt = await save(email, VERSION);
    return receipt === 'full' ? result(429, 'try_later') : result(202, 'received');
  } catch {
    return result(503, 'signup_unavailable');
  }
}
