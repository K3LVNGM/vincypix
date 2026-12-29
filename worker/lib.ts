export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  PHOTOS: R2Bucket;
  AUTH_SECRET?: string;
  STORAGE_LIMIT_BYTES?: string;
  TURNSTILE_SECRET?: string;
  RESEND_API_KEY?: string;
  NOTIFY_EMAIL?: string;
  FROM_EMAIL?: string;
}

export type Gallery = {
  id: string;
  slug: string;
  title: string;
  client_name: string;
  event_date: string;
  lang: 'en' | 'sw';
  pin_enc: string | null;
  expires_on: string | null;
  download_mode: 'high' | 'original';
  downloads: number;
  cover_id: string | null;
  created_at: number;
  last_opened_at: number | null;
  cover_style: 'split' | 'full' | 'plain';
  theme: 'light' | 'dark';
  favourites: number;
};
/** Photos follow the order of the albums, then their file names. Photos outside an album come last. */
export const PHOTO_ORDER = 'ORDER BY a.position IS NULL, a.position, p.filename COLLATE NOCASE, p.id';

export const VARIANTS = ['thumb', 'web', 'full'] as const;
export type Variant = (typeof VARIANTS)[number];
export const photoKey = (galleryId: string, photoId: string, v: Variant) => `galleries/${galleryId}/${photoId}/${v}`;

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

export const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export const now = () => Math.floor(Date.now() / 1000);
export const limitBytes = (env: Env) => Number(env.STORAGE_LIMIT_BYTES) || 9_500_000_000;

export async function body(request: Request, max = 20_000): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length') || 0) > max) throw new HttpError(413, 'too_large');
  try {
    const data = await request.json();
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch {
    /* handled below */
  }
  throw new HttpError(400, 'body');
}

/** Browsers always send Origin on writes, so this blocks cross-site requests. */
export function requireSameOrigin(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) throw new HttpError(403, 'origin');
}

/* ---------- crypto ---------- */
const te = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const randomId = (bytes = 16) => b64(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (s: string) => b64(await crypto.subtle.digest('SHA-256', te.encode(s)));

function secret(env: Env) {
  if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32) throw new HttpError(503, 'not_configured');
  return env.AUTH_SECRET;
}

export async function hmac(env: Env, purpose: string, msg: string) {
  const key = await crypto.subtle.importKey('raw', te.encode(secret(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', key, te.encode(`${purpose}\n${msg}`)));
}

export function safeEqual(a: string, b: string) {
  const x = te.encode(a);
  const y = te.encode(b);
  if (x.byteLength !== y.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

async function aes(env: Env) {
  const raw = await crypto.subtle.digest('SHA-256', te.encode(`gallery-pin\n${secret(env)}`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function encryptPin(env: Env, pin: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(env), te.encode(pin)))}`;
}
export async function decryptPin(env: Env, enc: string) {
  const [iv, data] = enc.split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aes(env), unb64(data)));
}

/* ---------- cookies ---------- */
export function getCookie(request: Request, name: string) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}
export const setCookie = (name: string, value: string, path: string, maxAge: number, sameSite: 'Strict' | 'Lax') =>
  `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=${sameSite}`;

/* ---------- rate limiting ---------- */
/** Counts one attempt and throws once the limit for the window is passed. */
export async function limit(env: Env, name: string, max: number, windowSeconds: number) {
  const key = await sha256(name);
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    `INSERT INTO attempts (key, count, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN reset_at <= ?3 THEN 1 ELSE count + 1 END,
       reset_at = CASE WHEN reset_at <= ?3 THEN ?2 ELSE reset_at END
     RETURNING count, reset_at`,
  )
    .bind(key, now + windowSeconds, now)
    .first<{ count: number; reset_at: number }>();
  if (row && row.count > max) throw new HttpError(429, 'too_many', { retryAfter: Math.max(1, row.reset_at - now) });
}
export const clearLimit = async (env: Env, name: string) =>
  env.DB.prepare('DELETE FROM attempts WHERE key = ?1').bind(await sha256(name)).run();
export const clientIp = (request: Request) => request.headers.get('CF-Connecting-IP') || 'local';

/* ---------- galleries ---------- */
/** A gallery stays open until the end of its last day, Tanzanian time. */
export const isExpired = (g: Pick<Gallery, 'expires_on'>) =>
  !!g.expires_on && Date.now() > Date.parse(`${g.expires_on}T23:59:59+03:00`);

export async function serveImage(env: Env, request: Request, key: string) {
  const obj = await env.PHOTOS.get(key, { onlyIf: request.headers });
  if (!obj) throw new HttpError(404, 'not_found');
  const headers = new Headers({
    etag: obj.httpEtag,
    'cache-control': 'private, max-age=3600',
    'x-content-type-options': 'nosniff',
    'x-robots-tag': 'noindex',
  });
  if (!('body' in obj)) return new Response(null, { status: 304, headers });
  headers.set('content-type', obj.httpMetadata?.contentType || 'image/jpeg');
  headers.set('content-length', String(obj.size));
  return new Response(obj.body, { headers });
}

export const disposition = (filename: string) =>
  `attachment; filename="${filename.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`;
