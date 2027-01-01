/** What a client can do with their private link: open, unlock, view and download. */
import {
  body, clearLimit, clientIp, decryptPin, disposition, getCookie, hmac, HttpError, isExpired, json, limit, now, photoKey, PHOTO_ORDER, randomId,
  requireSameOrigin, safeEqual, serveImage, setCookie, sha256, str, type Env, type Gallery,
} from './lib';
import { splitParts } from '../src/data/zip-parts';
import { uniqueNames, zipStream } from './zip';

const REMEMBER = 30 * 86400;
type Photo = { id: string; filename: string; mime: string; width: number; height: number; size: number; crc32: number; album: string | null };
type Picks = { id: string; name: string; note: string; sent_at: number | null };

const passFor = (env: Env, g: Gallery, exp: number) => hmac(env, 'gallery', `${g.id}.${g.pin_enc}.${exp}`);

async function isUnlocked(request: Request, env: Env, g: Gallery) {
  if (!g.pin_enc) return true;
  const [exp, sig] = getCookie(request, `vp_g_${g.id}`).split('.');
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, await passFor(env, g, Number(exp)));
}

const listPhotos = async (env: Env, g: Gallery) =>
  (
    await env.DB.prepare(
      `SELECT p.id, p.filename, p.mime, p.width, p.height, p.size_full AS size, p.crc32, p.album_id AS album
       FROM photos p LEFT JOIN albums a ON a.id = p.album_id
       WHERE p.gallery_id = ?1 AND p.status = 'ready' ${PHOTO_ORDER}`,
    )
      .bind(g.id)
      .all<Photo>()
  ).results;

/* ---------- favourites ---------- */
// A list belongs to the device that started it, through a cookie. Two people can each make their own.
const picksCookie = (g: Gallery) => `vp_f_${g.id}`;
async function myPicks(request: Request, env: Env, g: Gallery) {
  const token = getCookie(request, picksCookie(g));
  if (!token || !g.favourites) return null;
  return env.DB.prepare('SELECT id, name, note, sent_at FROM pick_lists WHERE gallery_id = ?1 AND token_hash = ?2').bind(g.id, await sha256(token)).first<Picks>();
}
const pickedIds = async (env: Env, list: string) =>
  (await env.DB.prepare('SELECT photo_id FROM picks WHERE list_id = ?1').bind(list).all<{ photo_id: string }>()).results.map((r) => r.photo_id);

async function changePicks(request: Request, env: Env, g: Gallery, what: string) {
  if (!g.favourites) throw new HttpError(403, 'favourites_off');
  const b = await body(request);
  if (what === 'start') {
    const name = str(b.name, 80);
    if (!name) throw new HttpError(422, 'name');
    await limit(env, `picks:${g.id}:${clientIp(request)}`, 20, 3600);
    const { n } = (await env.DB.prepare('SELECT COUNT(*) AS n FROM pick_lists WHERE gallery_id = ?1').bind(g.id).first<{ n: number }>())!;
    if (n >= 200) throw new HttpError(429, 'too_many', { retryAfter: 3600 });
    const token = randomId(24);
    await env.DB.prepare('INSERT INTO pick_lists (id, gallery_id, token_hash, name, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(randomId(), g.id, await sha256(token), name, now())
      .run();
    return json({ ok: true }, 201, { 'set-cookie': setCookie(picksCookie(g), token, `/api/g/${g.slug}`, 365 * 86400, 'Lax') });
  }
  const mine = await myPicks(request, env, g);
  if (!mine) throw new HttpError(409, 'no_list');
  if (what === 'set') {
    const photo = str(b.photo, 30);
    await env.DB.batch([
      b.on === false
        ? env.DB.prepare('DELETE FROM picks WHERE list_id = ?1 AND photo_id = ?2').bind(mine.id, photo)
        : env.DB.prepare(
            `INSERT INTO picks (list_id, photo_id) SELECT ?1, id FROM photos WHERE id = ?2 AND gallery_id = ?3 AND status = 'ready' ON CONFLICT DO NOTHING`,
          ).bind(mine.id, photo, g.id),
      env.DB.prepare('UPDATE pick_lists SET updated_at = ?1 WHERE id = ?2').bind(now(), mine.id),
    ]);
    return json({ ok: true });
  }
  if (what === 'send') {
    await env.DB.prepare('UPDATE pick_lists SET note = ?1, sent_at = ?2, updated_at = ?2 WHERE id = ?3').bind(str(b.note, 1000), now(), mine.id).run();
    return json({ ok: true });
  }
  throw new HttpError(404, 'not_found');
}

export async function handleClient(request: Request, env: Env, ctx: ExecutionContext, path: string[]) {
  const [slug, action, id, variant] = path;
  if (!/^[a-z0-9-]{3,90}$/.test(slug || '')) throw new HttpError(404, 'not_found');
  const g = await env.DB.prepare('SELECT * FROM galleries WHERE slug = ?1').bind(slug).first<Gallery>();
  if (!g) throw new HttpError(404, 'not_found');
  if (isExpired(g)) throw new HttpError(410, 'expired', { lang: g.lang });

  if (action === 'unlock' && request.method === 'POST') {
    requireSameOrigin(request);
    const pin = str((await body(request)).pin, 20);
    if (!g.pin_enc) return json({ ok: true });
    const who = `pin:${g.id}:${clientIp(request)}`;
    await limit(env, who, 8, 900);
    await limit(env, `pin:${g.id}`, 60, 3600);
    // Compare equal-length digests, so the time taken never hints at the PIN's length.
    if (!safeEqual(await sha256(pin), await sha256(await decryptPin(env, g.pin_enc)))) throw new HttpError(401, 'wrong_pin');
    await clearLimit(env, who);
    const exp = Math.floor(Date.now() / 1000) + REMEMBER;
    return json({ ok: true }, 200, {
      'set-cookie': setCookie(`vp_g_${g.id}`, `${exp}.${await passFor(env, g, exp)}`, `/api/g/${g.slug}`, REMEMBER, 'Lax'),
    });
  }

  if (!(await isUnlocked(request, env, g))) throw new HttpError(401, 'locked', { title: g.title, lang: g.lang });
  if (action === 'picks' && request.method === 'POST') {
    requireSameOrigin(request);
    return changePicks(request, env, g, id);
  }
  if (request.method !== 'GET') throw new HttpError(405, 'method');

  if (!action) {
    const [photos, albums, mine] = await Promise.all([
      listPhotos(env, g),
      env.DB.prepare('SELECT id, name FROM albums WHERE gallery_id = ?1 ORDER BY position').bind(g.id).all<{ id: string; name: string }>(),
      myPicks(request, env, g),
    ]);
    ctx.waitUntil(
      env.DB.prepare('UPDATE galleries SET last_opened_at = ?1 WHERE id = ?2').bind(Math.floor(Date.now() / 1000), g.id).run(),
    );
    return json({
      title: g.title,
      client: g.client_name,
      date: g.event_date,
      lang: g.lang,
      expires: g.expires_on,
      downloads: !!g.downloads,
      cover: photos.some((p) => p.id === g.cover_id) ? g.cover_id : (photos[0]?.id ?? null),
      style: g.cover_style,
      theme: g.theme,
      favourites: !!g.favourites,
      albums: albums.results,
      photos: photos.map((p) => ({ id: p.id, w: p.width, h: p.height, name: p.filename, size: p.size, album: p.album })),
      mine: mine && { name: mine.name, note: mine.note, sent: !!mine.sent_at, photos: await pickedIds(env, mine.id) },
    });
  }

  if (action === 'img' && /^[\w-]{22}$/.test(id || '') && (variant === 'thumb' || variant === 'web')) {
    return serveImage(env, request, photoKey(g.id, id, variant));
  }

  if (!g.downloads) throw new HttpError(403, 'downloads_off');

  if (action === 'photo' && /^[\w-]{22}$/.test(id || '')) {
    const p = await env.DB.prepare(`SELECT filename FROM photos WHERE id = ?1 AND gallery_id = ?2 AND status = 'ready'`)
      .bind(id, g.id)
      .first<{ filename: string }>();
    if (!p) throw new HttpError(404, 'not_found');
    const res = await serveImage(env, request, photoKey(g.id, id, 'full'));
    res.headers.set('content-disposition', disposition(p.filename));
    return res;
  }

  // zip/<all, picks or an album id>/<part>
  if (action === 'zip' && /^\d{1,3}$/.test(variant || '')) {
    const mine = id === 'picks' ? await myPicks(request, env, g) : null;
    const picked = new Set(mine ? await pickedIds(env, mine.id) : []);
    const photos = (await listPhotos(env, g)).filter((p) => id === 'all' || (id === 'picks' ? picked.has(p.id) : p.album === id));
    const names = uniqueNames(photos.map((p) => p.filename));
    const parts = splitParts(photos.map((p, i) => ({ ...p, zipName: names[i] })));
    const part = parts[Number(variant) - 1];
    if (!part) throw new HttpError(404, 'not_found');
    const { readable, total, run } = zipStream(
      part.map((p) => ({ key: photoKey(g.id, p.id, 'full'), name: p.zipName, size: p.size, crc: p.crc32 })),
      async (key) => (await env.PHOTOS.get(key))?.body ?? null,
    );
    ctx.waitUntil(run());
    const suffix = parts.length > 1 ? ` ${variant} of ${parts.length}` : '';
    return new Response(readable, {
      headers: {
        'content-type': 'application/zip',
        'content-length': String(total),
        'content-disposition': disposition(`${g.title.replace(/[/\\:*?"<>|]/g, ' ')}${suffix}.zip`),
        'cache-control': 'private, no-store',
      },
    });
  }
  throw new HttpError(404, 'not_found');
}
