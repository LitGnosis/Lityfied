import {passportSandboxOrigin, passportSandboxSupabaseConfig, passportSandboxDatabaseUrl} from '@/lib/passport-sandbox';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VERSION = '1';
const reply = (data: unknown, status = 200) => Response.json(data, {
  status, headers: {'cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-content-type-options':'nosniff'}
});
const match = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

// Only an explicitly configured sandbox project; never return provider credentials.
function authConfig(req: Request) {
  if (!passportSandboxOrigin(req) || !passportSandboxDatabaseUrl()) return null;
  const provider = passportSandboxSupabaseConfig();
  return provider ? {key:provider.anonKey,origin:provider.url} : null;
}

export function GET(req: Request) {
  return reply({enabled:Boolean(authConfig(req)), version:VERSION});
}

async function payload(req: Request): Promise<Record<string,unknown> | null> {
  if (!req.body || Number(req.headers.get('content-length') ?? 0) > 1024) return null;
  const reader = req.body.getReader();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let text = '', bytes = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1024) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value,{stream:true});
    }
    const value:unknown = JSON.parse(text + decoder.decode());
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : null;
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export async function POST(req:Request) {
  const cfg = authConfig(req);
  if (!cfg) return reply({error:'sandbox_disabled'},404);
  const site = req.headers.get('sec-fetch-site');
  if (req.headers.get('origin') !== passportSandboxOrigin(req) || (site && site !== 'same-origin'))
    return reply({error:'origin_not_allowed'},403);
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    return reply({error:'json_required'},415);
  const body = await payload(req);
  if (!body) return reply({error:'invalid_request'},400);
  try {
    const headers:Record<string,string> = {apikey:cfg.key, 'Content-Type':'application/json'};
    const request = (path:string,json?:unknown) => fetch(cfg.origin + '/auth/v1/' + path, {
      method:'POST',headers,body:json ? JSON.stringify(json) : undefined,
      signal:AbortSignal.timeout(7000),cache:'no-store',redirect:'error'
    });
    if (body.action === 'signout' && Object.keys(body).length === 1) {
      const auth = req.headers.get('authorization') ?? '';
      if (!/^Bearer [A-Za-z0-9._-]{40,4096}$/.test(auth)) return reply({error:'invalid_session'},401);
      headers.Authorization = auth;
      const provider = await request('logout?scope=local');
      return provider.ok || provider.status === 401 || provider.status === 403
        ? reply({signedOut:true}) : reply({error:'auth_unavailable'},503);
    }
    if (typeof body.email !== 'string' || body.email.length > 254 || !match.test(body.email.trim()))
      return reply({error:'invalid_email'},400);
    const email = body.email.trim().toLowerCase();
    if (body.action === 'request' && Object.keys(body).length === 2) {
      const provider = await request('otp',{email,create_user:false});
      if (provider.status === 429) return reply({error:'try_later'},429);
      if (provider.status >= 500) return reply({error:'auth_unavailable'},503);
      // Do not expose whether an address belongs to a provisioned tester.
      return reply({requested:true},202);
    }
    if (body.action === 'verify' && Object.keys(body).length === 3 &&
        typeof body.code === 'string' && /^\d{6}$/.test(body.code)) {
      const provider = await request('verify',{email,token:body.code,type:'email'});
      if (provider.status === 429) return reply({error:'try_later'},429);
      if (provider.status >= 500) return reply({error:'auth_unavailable'},503);
      if (!provider.ok) return reply({error:'invalid_or_expired_code'},401);
      const {access_token:token,expires_in:expires}:Record<string,unknown> = await provider.json();
      if (typeof token !== 'string' || !/^[A-Za-z0-9._-]{40,4096}$/.test(token) ||
          typeof expires !== 'number' || !Number.isFinite(expires) || expires < 1)
        return reply({error:'auth_unavailable'},503);
      // The sandbox tab gets an access token only. No refresh token, URL token, or long-lived cookie.
      return reply({token,expiresIn:Math.min(expires,3600)});
    }
    return reply({error:'invalid_request'},400);
  } catch { return reply({error:'auth_unavailable'},503); }
}
