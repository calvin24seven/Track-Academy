/**
 * Staff session for the URN area: magic link, then an authenticator (TOTP) code.
 * Tokens live in sessionStorage only (cleared when the tab closes). No data is cached.
 */
const URL_ = (import.meta.env.PUBLIC_SUPABASE_URL as string | undefined) || 'https://ddgchywxajftqdukcjbv.supabase.co';
const KEY = (import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined) || 'sb_publishable_FPIt9s1iy96nbU6p5JNHUw_S5xo1G9R';
const STORE = 'ta_staff_session';
/** Set when a staff link is requested, so a link that falls back to the homepage is forwarded here (see BaseLayout). */
export const PENDING_KEY = 'ta_staff_signin_pending';

export type Session = { access_token: string; refresh_token: string; expires_at: number };
type Factor = { id: string; factor_type: string; status: string; friendly_name?: string };

export class AuthError extends Error {}

function save(s: Session | null) {
  try { s ? sessionStorage.setItem(STORE, JSON.stringify(s)) : sessionStorage.removeItem(STORE); } catch { /* storage blocked */ }
}
export function load(): Session | null {
  try { const raw = sessionStorage.getItem(STORE); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export function claims(token: string): Record<string, any> {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(escape(atob(part.padEnd(part.length + (4 - part.length % 4) % 4, '=')))));
  } catch { return {}; }
}

async function auth(path: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = { apikey: KEY, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${URL_}/auth/v1/${path}`, { ...init, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new AuthError(body?.msg ?? body?.message ?? body?.error_description ?? res.statusText);
  return body;
}

function fromTokens(t: { access_token: string; refresh_token: string; expires_in?: number; expires_at?: number }): Session {
  const exp = t.expires_at ?? Math.floor(Date.now() / 1000) + Number(t.expires_in ?? 3600);
  return { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: exp };
}

/** Sends a sign-in link. Only existing accounts can sign in. */
export async function sendLink(email: string, redirectTo: string) {
  try { localStorage.setItem(PENDING_KEY, String(Date.now())); } catch { /* ignore */ }
  await auth(`otp?redirect_to=${encodeURIComponent(redirectTo)}`, { method: 'POST', body: JSON.stringify({ email, create_user: false }) });
}

/** Picks up tokens from a magic-link redirect. Returns an error message if the link failed. */
export function consumeRedirect(): string | null {
  const hash = new URLSearchParams(location.hash.slice(1));
  let error: string | null = null;
  if (hash.get('access_token') && hash.get('refresh_token')) {
    save(fromTokens({ access_token: hash.get('access_token')!, refresh_token: hash.get('refresh_token')!, expires_in: Number(hash.get('expires_in') ?? 3600) }));
    try { localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
  } else if (hash.get('error')) {
    error = hash.get('error_code') === 'otp_expired' ? 'That sign-in link has expired or was already used. Request a new one.' : `Sign-in failed: ${hash.get('error_description') ?? hash.get('error')}`;
  }
  if (hash.get('access_token') || hash.get('error')) history.replaceState(null, '', location.pathname + location.search);
  return error;
}

let refreshing: Promise<Session | null> | null = null;
export async function session(): Promise<Session | null> {
  const s = load();
  if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s;
  refreshing ??= auth('token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.refresh_token }) })
    .then((t) => { const n = fromTokens(t); save(n); return n; })
    .catch(() => { save(null); return null; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

export function aal(s: Session | null) { return s ? claims(s.access_token).aal : null; }
export function email(s: Session | null) { return s ? String(claims(s.access_token).email ?? '') : ''; }

export async function factors(s: Session): Promise<Factor[]> {
  const user = await auth('user', {}, s.access_token);
  return (user.factors ?? []) as Factor[];
}

/** Starts TOTP enrolment, clearing any half-finished attempt first. */
export async function enrol(s: Session): Promise<{ id: string; qr: string; secret: string }> {
  for (const f of await factors(s)) if (f.factor_type === 'totp' && f.status !== 'verified') await auth(`factors/${f.id}`, { method: 'DELETE' }, s.access_token).catch(() => {});
  const r = await auth('factors', { method: 'POST', body: JSON.stringify({ factor_type: 'totp', friendly_name: `Authenticator ${new Date().toISOString().slice(0, 16)}`, issuer: 'Track Academy staff' }) }, s.access_token);
  return { id: r.id, qr: qrSrc(r.totp.qr_code), secret: r.totp.secret };
}

/**
 * Supabase returns the QR either as bare SVG markup (current versions) or as raw SVG after "data:image/svg+xml;utf-8,".
 * Neither works as an image URL as-is (characters like # break it), so always build an encoded data URL.
 */
function qrSrc(qr: string): string {
  const s = qr.trim();
  if (/^data:[^,]*;base64,/.test(s)) return s;
  const svg = s.startsWith('data:') ? s.slice(s.indexOf(',') + 1) : s;
  let markup = svg;
  try { markup = decodeURIComponent(svg); } catch { /* already raw */ }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

/** Verifies a 6-digit code and upgrades the session to AAL2. */
export class SessionExpired extends AuthError {}
export class WrongCode extends AuthError {}

export async function verify(_s: Session, factorId: string, code: string): Promise<Session> {
  // The setup page can sit open for longer than the 1-hour access token, so always use a refreshed session.
  const s = await session();
  if (!s) throw new SessionExpired('Your sign-in has expired.');
  const ch = await auth(`factors/${factorId}/challenge`, { method: 'POST', body: '{}' }, s.access_token);
  const t = await auth(`factors/${factorId}/verify`, { method: 'POST', body: JSON.stringify({ challenge_id: ch.id, code }) }, s.access_token)
    .catch((e: Error) => { throw /invalid|code/i.test(e.message) ? new WrongCode(e.message) : e; });
  const n = fromTokens(t);
  save(n);
  return n;
}

export async function signOut() {
  const s = load();
  save(null);
  if (s) await auth('logout?scope=local', { method: 'POST' }, s.access_token).catch(() => {});
}

export class RpcError extends Error { constructor(message: string, public status: number, public code?: string) { super(message); } }

/** Calls a URN RPC with the current AAL2 session. */
export async function call<T = any>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const s = await session();
  if (!s) throw new RpcError('Signed out', 401);
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new RpcError(body?.message ?? res.statusText, res.status, body?.code);
  return body as T;
}
