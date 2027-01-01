/** Staff dashboard API: sign-in, team, galleries and photo uploads. */
import { cleanSitePhotos, content, sitePhotos } from './content';
import {
  body, clearLimit, clientIp, decryptPin, encryptPin, getCookie, hmac, HttpError, isExpired, json, limit, limitBytes, now, photoKey, PHOTO_ORDER, randomId,
  requireSameOrigin, safeEqual, serveImage, setCookie, sha256, str, VARIANTS, type Env, type Gallery, type Variant,
} from './lib';

type User = { id: string; email: string; name: string; role: 'owner' | 'member' };
const SESSION = 30 * 86400;
const COOKIE_PATH = '/api/admin';
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

async function currentUser(request: Request, env: Env) {
  const token = getCookie(request, 'vp_admin');
  if (!token) throw new HttpError(401, 'signed_out');
  const user = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
  )
    .bind(await sha256(token), now())
    .first<User>();
  if (!user) throw new HttpError(401, 'signed_out');
  return user;
}

async function startSession(env: Env, userId: string) {
  const token = randomId(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?1, ?2, ?3)')
    .bind(await sha256(token), userId, now() + SESSION)
    .run();
  return json({ ok: true }, 200, { 'set-cookie': setCookie('vp_admin', token, COOKIE_PATH, SESSION, 'Strict') });
}

/** The browser stretches the password (PBKDF2, 600k rounds) and sends only the derived key. */
const readKey = (v: unknown) => {
  const key = str(v, 64);
  if (!/^[0-9a-f]{64}$/.test(key)) throw new HttpError(422, 'password');
  return key;
};
const hashKey = (env: Env, salt: string, key: string) => hmac(env, 'password', `${salt}.${key}`);

async function login(request: Request, env: Env) {
  const b = await body(request);
  const email = str(b.email, 200).toLowerCase();
  const key = readKey(b.key);
  const who = [`login:${clientIp(request)}`, `login:${email}`];
  for (const w of who) await limit(env, w, 10, 900);
  const u = await env.DB.prepare('SELECT id, salt, pass_hash FROM users WHERE email = ?1')
    .bind(email)
    .first<{ id: string; salt: string; pass_hash: string }>();
  const ok = safeEqual(await hashKey(env, u?.salt ?? 'none', key), u?.pass_hash ?? 'none');
  if (!u || !ok) throw new HttpError(401, 'wrong_login');
  for (const w of who) await clearLimit(env, w);
  return startSession(env, u.id);
}

async function readInvite(env: Env, token: string) {
  const inv = await env.DB.prepare(
    `SELECT i.token_hash, i.role, i.user_id, u.email, u.name FROM invites i LEFT JOIN users u ON u.id = i.user_id
     WHERE i.token_hash = ?1 AND i.expires_at > ?2`,
  )
    .bind(await sha256(token), now())
    .first<{ token_hash: string; role: string; user_id: string | null; email: string | null; name: string | null }>();
  if (!inv) throw new HttpError(404, 'invite');
  return inv;
}

async function acceptInvite(request: Request, env: Env) {
  await limit(env, `invite:${clientIp(request)}`, 20, 900);
  const b = await body(request);
  const inv = await readInvite(env, str(b.token, 100));
  if (!b.key) return json({ reset: !!inv.user_id, email: inv.email, name: inv.name });
  const key = readKey(b.key);
  const salt = randomId();
  const hash = await hashKey(env, salt, key);
  let id = inv.user_id;
  let email = '';
  let name = '';
  if (!id) {
    email = str(b.email, 200).toLowerCase();
    name = str(b.name, 80);
    // Refuse addresses that Unicode normalization would change, so two look-alike spellings cannot both sign up.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email !== email.normalize('NFKC')) throw new HttpError(422, 'email');
    if (!name) throw new HttpError(422, 'name');
    if (await env.DB.prepare('SELECT 1 FROM users WHERE email = ?1').bind(email).first()) throw new HttpError(409, 'email_used');
  }
  // Claim the invite first, so one link can never be used twice.
  const claimed = await env.DB.prepare('DELETE FROM invites WHERE token_hash = ?1 RETURNING role').bind(inv.token_hash).first();
  if (!claimed) throw new HttpError(404, 'invite');
  if (id) {
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET salt = ?1, pass_hash = ?2 WHERE id = ?3').bind(salt, hash, id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(id),
    ]);
  } else {
    id = randomId();
    await env.DB.prepare('INSERT INTO users (id, email, name, role, salt, pass_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
      .bind(id, email, name, inv.role, salt, hash, now())
      .run();
  }
  return startSession(env, id);
}

/* ---------- galleries ---------- */
const slugify = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'gallery';
const slugTail = () => {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  return [...crypto.getRandomValues(new Uint8Array(8))].map((n) => abc[n % abc.length]).join('');
};

async function present(env: Env, g: Gallery & { photo_count?: number; bytes?: number }) {
  const { pin_enc, ...rest } = g;
  return { ...rest, downloads: !!g.downloads, favourites: !!g.favourites, pin: pin_enc ? await decryptPin(env, pin_enc) : '', expired: isExpired(g) };
}
const getGallery = async (env: Env, id: string) => {
  const g = await env.DB.prepare('SELECT * FROM galleries WHERE id = ?1').bind(id).first<Gallery>();
  if (!g) throw new HttpError(404, 'not_found');
  return g;
};

function readGallery(b: Record<string, unknown>) {
  const g = {
    title: str(b.title, 120),
    client_name: str(b.client_name, 120),
    event_date: str(b.event_date, 10),
    lang: b.lang === 'sw' ? 'sw' : 'en',
    pin: str(b.pin, 12),
    expires_on: str(b.expires_on, 10),
    download_mode: b.download_mode === 'original' ? 'original' : 'high',
    downloads: b.downloads === false ? 0 : 1,
    cover_style: ['full', 'plain'].includes(b.cover_style as string) ? (b.cover_style as string) : 'split',
    theme: b.theme === 'dark' ? 'dark' : 'light',
    favourites: b.favourites === false ? 0 : 1,
  };
  if (!g.title) throw new HttpError(422, 'title');
  if (g.pin && !/^[A-Za-z0-9]{4,12}$/.test(g.pin)) throw new HttpError(422, 'pin');
  if (g.event_date && !isDate(g.event_date)) throw new HttpError(422, 'event_date');
  if (g.expires_on && !isDate(g.expires_on)) throw new HttpError(422, 'expires_on');
  return g;
}

async function deleteFiles(env: Env, photos: { id: string; gallery_id: string }[]) {
  const keys = photos.flatMap((p) => VARIANTS.map((v) => photoKey(p.gallery_id, p.id, v)));
  for (let i = 0; i < keys.length; i += 1000) await env.PHOTOS.delete(keys.slice(i, i + 1000));
}

async function galleries(request: Request, env: Env, id?: string, sub?: string) {
  const m = request.method;
  if (!id) {
    if (m === 'GET') {
      const [list, used] = await env.DB.batch<Record<string, unknown>>([
        env.DB.prepare(
          `SELECT g.*, COUNT(p.id) AS photo_count, COALESCE(SUM(p.size_thumb + p.size_web + p.size_full), 0) AS bytes,
             COALESCE((SELECT id FROM photos WHERE id = g.cover_id AND status = 'ready'), MIN(p.id)) AS preview,
             (SELECT COUNT(*) FROM pick_lists WHERE gallery_id = g.id AND sent_at IS NOT NULL) AS sent_lists
           FROM galleries g LEFT JOIN photos p ON p.gallery_id = g.id AND p.status = 'ready'
           GROUP BY g.id ORDER BY g.created_at DESC`,
        ),
        env.DB.prepare('SELECT bytes FROM storage WHERE id = 1'),
      ]);
      return json({
        galleries: await Promise.all(list.results.map((g) => present(env, g as unknown as Gallery))),
        used: used.results[0]?.bytes ?? 0,
        limit: limitBytes(env),
      });
    }
    if (m === 'POST') {
      const g = readGallery(await body(request));
      const gid = randomId();
      const slug = `${slugify(g.title)}-${slugTail()}`;
      await env.DB.prepare(
        `INSERT INTO galleries (id, slug, title, client_name, event_date, lang, pin_enc, expires_on, download_mode, downloads, created_at,
           cover_style, theme, favourites)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`,
      )
        .bind(gid, slug, g.title, g.client_name, g.event_date, g.lang, g.pin ? await encryptPin(env, g.pin) : null,
          g.expires_on || null, g.download_mode, g.downloads, now(), g.cover_style, g.theme, g.favourites)
        .run();
      return json({ id: gid }, 201);
    }
    throw new HttpError(405, 'method');
  }

  const g = await getGallery(env, id);
  if (sub === 'photos' && m === 'POST') return addPhoto(request, env, g);
  if (sub === 'cover' && m === 'POST') {
    const pid = str((await body(request)).photo, 30);
    if (!(await env.DB.prepare('SELECT 1 FROM photos WHERE id = ?1 AND gallery_id = ?2').bind(pid, id).first())) throw new HttpError(404, 'not_found');
    await env.DB.prepare('UPDATE galleries SET cover_id = ?1 WHERE id = ?2').bind(pid, id).run();
    return json({ ok: true });
  }
  if (sub === 'albums' && m === 'PUT') return saveAlbums(request, env, id);
  if (sub === 'move' && m === 'POST') {
    const b = await body(request, 100_000);
    const album = str(b.album, 30) || null;
    if (album && !(await env.DB.prepare('SELECT 1 FROM albums WHERE id = ?1 AND gallery_id = ?2').bind(album, id).first())) throw new HttpError(404, 'not_found');
    await env.DB.prepare('UPDATE photos SET album_id = ?1 WHERE gallery_id = ?2 AND id IN (SELECT value FROM json_each(?3))')
      .bind(album, id, readIds(b.photos))
      .run();
    return json({ ok: true });
  }
  if (sub === 'remove' && m === 'POST') {
    const { results } = await env.DB.prepare('SELECT id, gallery_id FROM photos WHERE gallery_id = ?1 AND id IN (SELECT value FROM json_each(?2))')
      .bind(id, readIds((await body(request, 100_000)).photos))
      .all<{ id: string; gallery_id: string }>();
    const gone = JSON.stringify(results.map((p) => p.id));
    await deleteFiles(env, results);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM photos WHERE id IN (SELECT value FROM json_each(?1))').bind(gone),
      env.DB.prepare('UPDATE galleries SET cover_id = NULL WHERE id = ?1 AND cover_id IN (SELECT value FROM json_each(?2))').bind(id, gone),
    ]);
    return json({ ok: true });
  }
  if (sub === 'unpick' && m === 'POST') {
    await env.DB.prepare('DELETE FROM pick_lists WHERE id = ?1 AND gallery_id = ?2').bind(str((await body(request)).list, 30), id).run();
    return json({ ok: true });
  }
  if (sub) throw new HttpError(404, 'not_found');

  if (m === 'GET') {
    const [photos, albums, lists, picks] = await env.DB.batch<Record<string, unknown>>([
      env.DB.prepare(
        `SELECT p.id, p.filename, p.width, p.height, p.album_id AS album, p.size_thumb + p.size_web + p.size_full AS bytes
         FROM photos p LEFT JOIN albums a ON a.id = p.album_id WHERE p.gallery_id = ?1 AND p.status = 'ready' ${PHOTO_ORDER}`,
      ).bind(id),
      env.DB.prepare('SELECT id, name FROM albums WHERE gallery_id = ?1 ORDER BY position').bind(id),
      env.DB.prepare('SELECT id, name, note, sent_at, updated_at FROM pick_lists WHERE gallery_id = ?1 ORDER BY updated_at DESC').bind(id),
      env.DB.prepare('SELECT k.list_id, k.photo_id FROM picks k JOIN pick_lists l ON l.id = k.list_id WHERE l.gallery_id = ?1').bind(id),
    ]);
    return json({
      gallery: await present(env, g),
      photos: photos.results,
      albums: albums.results,
      picks: lists.results.map((l) => ({ ...l, photos: picks.results.filter((k) => k.list_id === l.id).map((k) => k.photo_id) })),
    });
  }
  if (m === 'PUT') {
    const n = readGallery(await body(request));
    if (n.download_mode !== g.download_mode && (await env.DB.prepare('SELECT 1 FROM photos WHERE gallery_id = ?1 LIMIT 1').bind(id).first()))
      throw new HttpError(409, 'mode_locked');
    // Keep the stored value when the PIN is unchanged, so clients who are already in stay in.
    const same = g.pin_enc && n.pin && (await decryptPin(env, g.pin_enc)) === n.pin;
    const pin = same ? g.pin_enc : n.pin ? await encryptPin(env, n.pin) : null;
    await env.DB.prepare(
      `UPDATE galleries SET title = ?1, client_name = ?2, event_date = ?3, lang = ?4, pin_enc = ?5, expires_on = ?6,
         download_mode = ?7, downloads = ?8, cover_style = ?10, theme = ?11, favourites = ?12 WHERE id = ?9`,
    )
      .bind(n.title, n.client_name, n.event_date, n.lang, pin, n.expires_on || null, n.download_mode, n.downloads, id, n.cover_style, n.theme, n.favourites)
      .run();
    return json({ ok: true });
  }
  if (m === 'DELETE') {
    const { results } = await env.DB.prepare('SELECT id, gallery_id FROM photos WHERE gallery_id = ?1').bind(id).all<{ id: string; gallery_id: string }>();
    await deleteFiles(env, results);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM photos WHERE gallery_id = ?1').bind(id),
      env.DB.prepare('DELETE FROM galleries WHERE id = ?1').bind(id),
    ]);
    return json({ ok: true });
  }
  throw new HttpError(405, 'method');
}

/** Photo ids from a request, as JSON for json_each. */
const readIds = (v: unknown) => {
  if (!Array.isArray(v) || v.length > 3000) throw new HttpError(422, 'photo');
  return JSON.stringify(v.map((x) => str(x, 30)));
};

/** Takes the whole list in its new order. An album that is left out is removed, and its photos stay in the gallery. */
async function saveAlbums(request: Request, env: Env, galleryId: string) {
  const sent = (await body(request)).albums;
  if (!Array.isArray(sent) || sent.length > 40) throw new HttpError(422, 'album');
  const had = new Set((await env.DB.prepare('SELECT id FROM albums WHERE gallery_id = ?1').bind(galleryId).all<{ id: string }>()).results.map((r) => r.id));
  const albums = sent.map((v) => {
    const a = (v ?? {}) as Record<string, unknown>;
    const name = str(a.name, 60);
    if (!name) throw new HttpError(422, 'album');
    const known = str(a.id, 30);
    return { id: had.delete(known) ? known : randomId(), name };
  });
  await env.DB.batch([
    ...[...had].map((id) => env.DB.prepare('DELETE FROM albums WHERE id = ?1').bind(id)),
    ...albums.map((a, i) =>
      env.DB.prepare('INSERT INTO albums (id, gallery_id, name, position) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (id) DO UPDATE SET name = ?3, position = ?4').bind(a.id, galleryId, a.name, i),
    ),
    env.DB.prepare('SELECT 1'),
  ]);
  return json({ albums });
}

/* ---------- photos ---------- */
const MIMES = ['image/jpeg', 'image/png', 'image/webp'];

async function addPhoto(request: Request, env: Env, g: Gallery) {
  const b = await body(request);
  const int = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) > 0 && (v as number) <= max ? (v as number) : 0);
  const filename = str(b.filename, 180).replace(/[\x00-\x1f/\\]/g, '_');
  const p = {
    width: int(b.width, 60_000),
    height: int(b.height, 60_000),
    thumb: int(b.thumb, 2_000_000),
    web: int(b.web, 15_000_000),
    full: int(b.full, 95_000_000),
  };
  const crc = Number.isInteger(b.crc32) && (b.crc32 as number) >= 0 && (b.crc32 as number) <= 0xffffffff ? (b.crc32 as number) : -1;
  if (!filename || crc < 0 || !MIMES.includes(b.mime as string) || Object.values(p).some((n) => !n)) throw new HttpError(422, 'photo');
  const album = str(b.album, 30) || null;
  const id = randomId();
  // The storage check and the insert are one statement, so parallel uploads cannot slip past the limit.
  const row = await env.DB.prepare(
    `INSERT INTO photos (id, gallery_id, filename, mime, width, height, size_thumb, size_web, size_full, crc32, created_at, album_id)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, (SELECT id FROM albums WHERE id = ?13 AND gallery_id = ?2) WHERE (SELECT bytes FROM storage WHERE id = 1) + ?7 + ?8 + ?9 <= ?12
     RETURNING id`,
  )
    .bind(id, g.id, filename, b.mime as string, p.width, p.height, p.thumb, p.web, p.full, crc, now(), limitBytes(env), album)
    .first();
  if (!row) throw new HttpError(507, 'storage_full');
  return json({ id }, 201);
}

type PhotoRow = { id: string; gallery_id: string; mime: string; status: string; size_thumb: number; size_web: number; size_full: number };
async function photos(request: Request, env: Env, id: string, sub?: string) {
  const p = await env.DB.prepare('SELECT * FROM photos WHERE id = ?1').bind(id).first<PhotoRow>();
  if (!p) throw new HttpError(404, 'not_found');
  const size = (v: Variant) => p[`size_${v}`];

  if (request.method === 'GET' && (sub === 'thumb' || sub === 'web')) return serveImage(env, request, photoKey(p.gallery_id, id, sub));

  if (request.method === 'PUT' && VARIANTS.includes(sub as Variant)) {
    const v = sub as Variant;
    if (p.status !== 'pending') throw new HttpError(409, 'already_uploaded');
    if (Number(request.headers.get('content-length')) !== size(v) || !request.body) throw new HttpError(400, 'size');
    await env.PHOTOS.put(photoKey(p.gallery_id, id, v), request.body, {
      httpMetadata: { contentType: v === 'full' ? p.mime : 'image/jpeg' },
    });
    return json({ ok: true });
  }
  if (request.method === 'POST' && sub === 'ready') {
    const heads = await Promise.all(VARIANTS.map((v) => env.PHOTOS.head(photoKey(p.gallery_id, id, v))));
    if (heads.some((h, i) => h?.size !== size(VARIANTS[i]))) throw new HttpError(409, 'incomplete');
    await env.DB.prepare(`UPDATE photos SET status = 'ready' WHERE id = ?1`).bind(id).run();
    return json({ ok: true });
  }
  if (request.method === 'DELETE' && !sub) {
    await deleteFiles(env, [p]);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM photos WHERE id = ?1').bind(id),
      env.DB.prepare('UPDATE galleries SET cover_id = NULL WHERE cover_id = ?1').bind(id),
    ]);
    return json({ ok: true });
  }
  throw new HttpError(405, 'method');
}

/* ---------- team ---------- */
async function team(request: Request, env: Env, me: User, id?: string) {
  if (request.method === 'GET' && !id) {
    const { results } = await env.DB.prepare('SELECT id, name, email, role FROM users ORDER BY created_at').all();
    return json({ users: results });
  }
  if (me.role !== 'owner') throw new HttpError(403, 'owner_only');
  if (request.method === 'POST' && !id) {
    const userId = str((await body(request)).user, 30) || null;
    if (userId && !(await env.DB.prepare('SELECT 1 FROM users WHERE id = ?1').bind(userId).first())) throw new HttpError(404, 'not_found');
    const token = randomId(24);
    await env.DB.prepare(`INSERT INTO invites (token_hash, role, user_id, expires_at) VALUES (?1, 'member', ?2, ?3)`)
      .bind(await sha256(token), userId, now() + 7 * 86400)
      .run();
    return json({ token }, 201);
  }
  if (request.method === 'DELETE' && id) {
    if (id === me.id) throw new HttpError(409, 'self');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(id),
      env.DB.prepare('DELETE FROM invites WHERE user_id = ?1').bind(id),
      env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(id),
    ]);
    return json({ ok: true });
  }
  throw new HttpError(405, 'method');
}

export async function handleAdmin(request: Request, env: Env, ctx: ExecutionContext, path: string[]) {
  const [area, id, sub] = path;
  if (request.method !== 'GET') requireSameOrigin(request);
  if (request.method === 'POST' && area === 'login') return login(request, env);
  if (request.method === 'POST' && area === 'invite') return acceptInvite(request, env);

  const me = await currentUser(request, env);
  if (area === 'me' && request.method === 'GET') {
    ctx.waitUntil(Promise.all([cleanup(env), cleanSitePhotos(env)]));
    return json({ user: me });
  }
  if (area === 'logout' && request.method === 'POST') {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256(getCookie(request, 'vp_admin'))).run();
    return json({ ok: true }, 200, { 'set-cookie': setCookie('vp_admin', '', COOKIE_PATH, 0, 'Strict') });
  }
  if (area === 'galleries') return galleries(request, env, id, sub);
  if (area === 'photos' && id) return photos(request, env, id, sub);
  if (area === 'content') return content(request, env, me.name, id, sub);
  if (area === 'site-photos') return sitePhotos(request, env, id, sub);
  if (area === 'team') return team(request, env, me, id);
  throw new HttpError(404, 'not_found');
}

/**
 * Tidy-up each time staff open the dashboard: unfinished uploads and old sign-in records. Never touches finished photos.
 * Not a cron trigger, because the Cloudflare account's free cron triggers are used by other projects.
 */
async function cleanup(env: Env) {
  const { results } = await env.DB.prepare(`SELECT id, gallery_id FROM photos WHERE status = 'pending' AND created_at < ?1 LIMIT 1000`)
    .bind(now() - 86400)
    .all<{ id: string; gallery_id: string }>();
  await deleteFiles(env, results);
  await env.DB.batch([
    ...results.map((p) => env.DB.prepare(`DELETE FROM photos WHERE id = ?1 AND status = 'pending'`).bind(p.id)),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(now()),
    env.DB.prepare('DELETE FROM invites WHERE expires_at < ?1').bind(now()),
    env.DB.prepare('DELETE FROM attempts WHERE reset_at < ?1').bind(now()),
  ]);
}
