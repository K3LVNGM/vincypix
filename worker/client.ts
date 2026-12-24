/** What a client can do with their private link: open, unlock, view and download. */
import {
  body, clearLimit, clientIp, decryptPin, disposition, getCookie, hmac, HttpError, isExpired, json, limit, photoKey,
  requireSameOrigin, safeEqual, serveImage, setCookie, str, type Env, type Gallery,
} from './lib';
import { splitParts, uniqueNames, zipStream } from './zip';

const REMEMBER = 30 * 86400;
type Photo = { id: string; filename: string; mime: string; width: number; height: number; size_full: number; crc32: number };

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
      `SELECT id, filename, mime, width, height, size_full, crc32 FROM photos
       WHERE gallery_id = ?1 AND status = 'ready' ORDER BY filename COLLATE NOCASE, id`,
    )
      .bind(g.id)
      .all<Photo>()
  ).results;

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
    if (!safeEqual(pin, await decryptPin(env, g.pin_enc))) throw new HttpError(401, 'wrong_pin');
    await clearLimit(env, who);
    const exp = Math.floor(Date.now() / 1000) + REMEMBER;
    return json({ ok: true }, 200, {
      'set-cookie': setCookie(`vp_g_${g.id}`, `${exp}.${await passFor(env, g, exp)}`, `/api/g/${g.slug}`, REMEMBER, 'Lax'),
    });
  }

  if (request.method !== 'GET') throw new HttpError(405, 'method');
  if (!(await isUnlocked(request, env, g))) throw new HttpError(401, 'locked', { title: g.title, lang: g.lang });

  if (!action) {
    const photos = await listPhotos(env, g);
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
      photos: photos.map((p) => ({ id: p.id, w: p.width, h: p.height, name: p.filename, size: p.size_full })),
      parts: g.downloads
        ? splitParts(photos).map((part) => ({ count: part.length, bytes: part.reduce((n, p) => n + p.size_full, 0) }))
        : [],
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

  if (action === 'zip' && /^\d{1,3}$/.test(id || '')) {
    const photos = await listPhotos(env, g);
    const names = uniqueNames(photos.map((p) => p.filename));
    const parts = splitParts(photos.map((p, i) => ({ ...p, zipName: names[i] })));
    const part = parts[Number(id) - 1];
    if (!part) throw new HttpError(404, 'not_found');
    const { readable, total, run } = zipStream(
      part.map((p) => ({ key: photoKey(g.id, p.id, 'full'), name: p.zipName, size: p.size_full, crc: p.crc32 })),
      async (key) => (await env.PHOTOS.get(key))?.body ?? null,
    );
    ctx.waitUntil(run());
    const suffix = parts.length > 1 ? ` ${id} of ${parts.length}` : '';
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
