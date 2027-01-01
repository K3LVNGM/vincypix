/// <reference types="@cloudflare/workers-types" />
/**
 * VincyPix Worker
 * - Draws the public pages with Astro, from the packages and photos saved in /admin.
 * - Serves the photos uploaded for those pages at /media.
 * - POST /api/enquiry: verifies Turnstile, stores the enquiry in D1,
 *   emails Vincy (and an auto-reply to the client) through Resend when configured.
 */

import { handle } from '@astrojs/cloudflare/handler';
import { handleAdmin } from './admin';
import { adminApp, galleryApp } from './apps';
import { handleClient } from './client';
import { readDocs, serveMedia } from './content';
import { clientIp, HttpError, json, limit, sha256, str, type Env } from './lib';

const SERVICES = ['weddings', 'safari', 'corporate', 'events', 'studio', 'other'] as const;
const MAX = { name: 120, email: 200, phone: 40, text: 200, message: 4000 };

type Enquiry = {
  lang: 'en' | 'sw';
  service: (typeof SERVICES)[number];
  package: string;
  name: string;
  email: string;
  phone: string;
  event_date: string;
  location: string;
  group_size: string;
  message: string;
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

async function verifyTurnstile(env: Env, token: string, ip: string | null) {
  if (!env.TURNSTILE_SECRET) return true; // not configured (local dev)
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  const out = (await res.json()) as { success: boolean };
  return out.success === true;
}

async function sendEmail(env: Env, to: string, subject: string, html: string, replyTo?: string) {
  if (!env.RESEND_API_KEY) return;
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.FROM_EMAIL || 'VincyPix <onboarding@resend.dev>',
      to: [to],
      subject,
      html,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
  });
}

function parse(form: FormData): Enquiry | { error: string } {
  const service = str(form.get('service'), 20) as Enquiry['service'];
  const e: Enquiry = {
    lang: form.get('lang') === 'sw' ? 'sw' : 'en',
    service,
    package: str(form.get('package'), MAX.text),
    name: str(form.get('name'), MAX.name),
    email: str(form.get('email'), MAX.email),
    phone: str(form.get('phone'), MAX.phone),
    event_date: str(form.get('event_date'), 20),
    location: str(form.get('location'), MAX.text),
    group_size: str(form.get('group_size'), 20),
    message: str(form.get('message'), MAX.message),
  };
  if (!SERVICES.includes(service)) return { error: 'service' };
  if (e.name.length < 2) return { error: 'name' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.email)) return { error: 'email' };
  if (e.event_date && !/^\d{4}-\d{2}-\d{2}$/.test(e.event_date)) return { error: 'event_date' };
  return e;
}

async function handleEnquiry(request: Request, env: Env, ctx: ExecutionContext) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, error: 'body' }, 400);
  }

  // Honeypot: real people never fill this hidden field.
  if (str(form.get('company_website'), 200)) return json({ ok: true });

  const ip = request.headers.get('CF-Connecting-IP');
  // Each enquiry can send an email to any address typed in, so one IP gets a limited number per hour.
  await limit(env, `enquiry:${clientIp(request)}`, 20, 3600);
  if (!(await verifyTurnstile(env, str(form.get('cf-turnstile-response'), 2048), ip))) {
    return json({ ok: false, error: 'captcha' }, 400);
  }

  const parsed = parse(form);
  if ('error' in parsed) return json({ ok: false, error: parsed.error }, 422);
  const e = parsed;

  await env.DB.prepare(
    `INSERT INTO enquiries (lang, service, package, name, email, phone, event_date, location, group_size, message)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
  )
    .bind(e.lang, e.service, e.package, e.name, e.email, e.phone, e.event_date, e.location, e.group_size, e.message)
    .run();

  const rows = (
    [
      ['Service', e.service],
      ['Package', e.package],
      ['Name', e.name],
      ['Email', e.email],
      ['Phone / WhatsApp', e.phone],
      ['Date', e.event_date],
      ['Location', e.location],
      ['Guests / group size', e.group_size],
      ['Language', e.lang],
    ] as const
  )
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#777">${k}</td><td>${esc(v)}</td></tr>`)
    .join('');

  const replyCopy =
    e.lang === 'sw'
      ? {
          subject: 'Tumepokea ombi lako — VincyPix',
          body: `<p>Habari ${esc(e.name)},</p><p>Asante kwa kuwasiliana na VincyPix. Nimepokea ombi lako la <b>${esc(e.service)}</b> na nitakujibu mwenyewe.</p><p>Karibu sana,<br>Vincy</p>`,
        }
      : {
          subject: 'We received your enquiry — VincyPix',
          body: `<p>Hi ${esc(e.name)},</p><p>Thank you for reaching out to VincyPix. I've received your <b>${esc(e.service)}</b> enquiry and will reply personally.</p><p>Warmly,<br>Vincy</p>`,
        };

  if (env.NOTIFY_EMAIL) {
    ctx.waitUntil(
      Promise.allSettled([
        sendEmail(
          env,
          env.NOTIFY_EMAIL,
          `New ${e.service} enquiry — ${e.name}`,
          `<h2>New enquiry</h2><table>${rows}</table><p style="white-space:pre-wrap">${esc(e.message)}</p>`,
          e.email,
        ),
        sendEmail(env, e.email, replyCopy.subject, replyCopy.body),
      ]),
    );
  }

  return json({ ok: true });
}

/** Private pages: never indexed, never framed, and only our own scripts may run. */
async function appPage(request: Request, env: Env, path: string) {
  const res = await env.ASSETS.fetch(new Request(new URL(path, request.url), { headers: request.headers }));
  const out = new Response(res.body, res);
  out.headers.set('x-robots-tag', 'noindex, nofollow');
  out.headers.set('x-frame-options', 'DENY');
  out.headers.set('x-content-type-options', 'nosniff');
  out.headers.set('referrer-policy', 'no-referrer');
  out.headers.set('cache-control', 'no-cache');
  out.headers.set(
    'content-security-policy',
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  );
  return out;
}

// Filled in by astro.config.mjs.
declare const __PAGES__: string[];
declare const __BUILD__: string;
const LOST = '/404';

/**
 * A public page. Drawing one costs more than Cloudflare's free 10 ms, so a finished page is stored in R2 and used
 * until something is saved in /admin or a new build goes live. Each server also holds what it used.
 */
type Page = { html: string; etag: string };
let held = { stamp: '', pages: new Map<string, Page>() };
async function page(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/(.)\/$/, '$1');
  const lost = !__PAGES__.includes(path);
  if (request.method !== 'GET' && request.method !== 'HEAD') return handle(request as never, env as never, ctx) as unknown as Promise<Response>;

  const stamp = `${__BUILD__} ${(await readDocs(env)).stamp}`;
  if (held.stamp !== stamp) held = { stamp, pages: new Map() };
  const { pages } = held;
  const name = lost ? LOST : path;
  let hit = pages.get(name);
  if (!hit) {
    // One stored copy per page, replaced when it is out of date, so these never pile up.
    const key = `pages${name}`;
    const stored = await env.PHOTOS.get(key).catch(() => null);
    if (stored?.customMetadata?.stamp === stamp) hit = { html: await stored.text(), etag: stored.customMetadata.etag };
    else {
      const ask = new Request(new URL(lost ? LOST : url.pathname, url), { headers: request.headers });
      const res = (await handle(ask as never, env as never, ctx)) as unknown as Response;
      if (res.status !== (lost ? 404 : 200) || !res.headers.get('content-type')?.startsWith('text/html')) return res;
      const html = await res.text();
      hit = { html, etag: `"${await sha256(html)}"` };
      ctx.waitUntil(env.PHOTOS.put(key, html, { customMetadata: { stamp, etag: hit.etag } }).catch((err) => console.error('page not stored', err)));
    }
    pages.set(name, hit);
  }
  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'public, max-age=0, must-revalidate',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'SAMEORIGIN',
    'referrer-policy': 'strict-origin-when-cross-origin',
    etag: hit.etag,
  };
  if (lost) return new Response(hit.html, { status: 404, headers });
  const same = request.headers.get('if-none-match')?.replace(/^W\//, '') === hit.etag;
  return same ? new Response(null, { status: 304, headers }) : new Response(hit.html, { headers });
}

async function api(request: Request, env: Env, ctx: ExecutionContext, path: string[]) {
  try {
    if (path[0] === 'enquiry') return await handleEnquiry(request, env, ctx);
    if (path[0] === 'admin') return await handleAdmin(request, env, ctx, path.slice(1));
    if (path[0] === 'g') return await handleClient(request, env, ctx, path.slice(1));
    throw new HttpError(404, 'not_found');
  } catch (err) {
    if (err instanceof HttpError) return json({ ok: false, error: err.code, ...err.extra }, err.status);
    console.error('api failed', err);
    return json({ ok: false, error: 'server' }, 500);
  }
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const parts = new URL(request.url).pathname.split('/').filter(Boolean);
    if (parts[0] === 'api') return api(request, env, ctx, parts.slice(1));
    if (parts[0] === 'g' && parts.length === 2) {
      const res = await appPage(request, env, '/g/');
      if (!/^[a-z0-9-]{3,90}$/.test(parts[1])) return res;
      // Every gallery installs under its own name.
      const link = `<link rel="manifest" href="/g/${parts[1]}/app.webmanifest">`;
      return new HTMLRewriter().on('head', { element: (e) => void e.append(link, { html: true }) }).transform(res);
    }
    if (parts[0] === 'g' && parts.length === 3 && parts[2] === 'app.webmanifest')
      return galleryApp(env, parts[1]).catch((err) => (err instanceof HttpError ? json({ ok: false, error: err.code }, err.status) : Promise.reject(err)));
    if (parts[0] === 'admin' && parts[1] === 'app.webmanifest') return adminApp();
    if (parts[0] === 'admin' && parts.length === 1) return appPage(request, env, '/admin/');
    if (parts[0] === 'media' && parts.length === 3) return serveMedia(env, parts[1], parts[2]);
    return page(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
