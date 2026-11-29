import { validateUrnPayload } from '../../../src/lib/urn/schema.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const siteOrigin = Deno.env.get('URN_SITE_ORIGIN') ?? 'https://trackacademy.co.uk';

const cors = { 'Access-Control-Allow-Origin': siteOrigin, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info', 'Vary': 'Origin' };
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const rpc = async (name: string, body: unknown) => fetch(`${url}/rest/v1/rpc/${name}`, {
  method: 'POST', headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

Deno.serve(async (request) => {
  if (request.headers.get('origin') !== siteOrigin) return response({ error: 'Origin not allowed' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return response({ error: 'Method not allowed' }, 405);
  const secretsRes = await rpc('urn_server_secrets', {});
  if (!secretsRes.ok) return response({ error: 'Service unavailable' }, 503);
  const { turnstile_secret: turnstileSecret, ip_hash_salt: salt } = await secretsRes.json();
  if (!turnstileSecret || !salt) return response({ error: 'Service unavailable' }, 503);
  const size = Number(request.headers.get('content-length') ?? 0);
  if (size > 20_000) return response({ error: 'Submission too large' }, 413);
  const bodyText = await request.text();
  if (bodyText.length > 20_000) return response({ error: 'Submission too large' }, 413);
  let input: Record<string, unknown>;
  try { input = JSON.parse(bodyText); } catch { return response({ error: 'Invalid JSON' }, 400); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return response({ error: 'Invalid JSON' }, 400);
  if (input.website) return response({ ok: true }, 200); // honeypot
  const token = String(input.turnstile_token ?? '');
  const ip = request.headers.get('cf-connecting-ip') ?? '';
  if (!ip || !token) return response({ error: 'Verification required' }, 400);
  const challenge = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST', body: new URLSearchParams({ secret: turnstileSecret, response: token, remoteip: ip }), signal: AbortSignal.timeout(5000),
  }).then((r) => r.json()).catch(() => ({ success: false }));
  if (!challenge.success || challenge.hostname !== new URL(siteOrigin).hostname) return response({ error: 'Verification failed' }, 403);
  const configRes = await rpc('urn_public_config', {});
  if (!configRes.ok) return response({ error: 'Service unavailable' }, 503);
  const config = await configRes.json();
  const options: Record<string, string[]> = {};
  for (const row of config.options as {kind:string;value:string}[]) (options[row.kind] ??= []).push(row.value);
  const parsed = validateUrnPayload(input.payload, options);
  if (!parsed.ok) return response({ errors: parsed.errors }, 422);
  const consents = input.consents as Record<string, { accepted?: boolean; wording?: string; version?: string }> | undefined;
  if (!consents?.privacy_ack?.accepted || !consents.privacy_ack.wording || !consents.privacy_ack.version) return response({ error: 'Privacy acknowledgement required' }, 422);
  const dob = new Date(`${parsed.value.date_of_birth}T00:00:00Z`);
  const now = new Date();
  const age = now.getUTCFullYear() - dob.getUTCFullYear() - (now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate()) ? 1 : 0);
  if (age < 18 && (!consents.guardian_consent?.accepted || !consents.guardian_consent.wording || !consents.guardian_consent.version)) return response({ error: 'Guardian consent required' }, 422);
  const idem = String(input.idem_key ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idem)) return response({ error: 'Invalid idempotency key' }, 422);
  const material = new TextEncoder().encode(`${salt}:${ip}`);
  const ipHash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', material)), (v) => v.toString(16).padStart(2,'0')).join('');
  const result = await rpc('urn_submit', { payload: parsed.value, consents, ip_hash: ipHash, idem_key: idem });
  if (!result.ok) {
    const status = result.status === 429 ? 429 : result.status === 400 ? 422 : 503;
    console.error('urn-submit RPC failed', result.status); // Never log body or personal data.
    return response({ error: status === 429 ? 'Too many requests' : 'Could not submit. Please retry.' }, status);
  }
  const record = await result.json();
  // Email is queued atomically by urn_submit. The alert worker claims it later.
  return response(record, 201);
});
