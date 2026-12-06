/// <reference types="@cloudflare/workers-types" />
/**
 * VincyPix Worker
 * - Serves the static Astro build (ASSETS binding).
 * - POST /api/enquiry: verifies Turnstile, stores the enquiry in D1,
 *   emails Vincy (and an auto-reply to the client) through Resend when configured.
 */

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  TURNSTILE_SECRET?: string;
  RESEND_API_KEY?: string;
  NOTIFY_EMAIL?: string;
  FROM_EMAIL?: string;
}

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

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const str = (v: unknown, max: number) =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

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
          body: `<p>Habari ${esc(e.name)},</p><p>Asante kwa kuwasiliana na VincyPix. Nimepokea ombi lako la <b>${esc(e.service)}</b> na nitakujibu ndani ya saa 24.</p><p>Karibu sana,<br>Vincy</p>`,
        }
      : {
          subject: 'We received your enquiry — VincyPix',
          body: `<p>Hi ${esc(e.name)},</p><p>Thank you for reaching out to VincyPix. I've received your <b>${esc(e.service)}</b> enquiry and will reply within 24 hours.</p><p>Warmly,<br>Vincy</p>`,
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

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/enquiry') {
      try {
        return await handleEnquiry(request, env, ctx);
      } catch (err) {
        console.error('enquiry failed', err);
        return json({ ok: false, error: 'server' }, 500);
      }
    }
    if (url.pathname.startsWith('/api/')) return json({ ok: false, error: 'not_found' }, 404);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
